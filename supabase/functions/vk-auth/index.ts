// Вход через VK ID: меняет код авторизации на одноразовый токен входа Supabase.
// Развёртывание: supabase functions deploy vk-auth --no-verify-jwt
// Секреты: VK_APP_ID, SITE_URL (https://www.teacher.nmchv.ru/), при необходимости VK_SERVICE_TOKEN.
const env = (name: string) => Deno.env.get(name) ?? "";
const SITE = env("SITE_URL");
// Приложение Android держит страницы внутри себя и обращается с этого адреса.
const APP_ORIGIN = "https://appassets.androidplatform.net";
const SITE_ORIGIN = SITE ? new URL(SITE).origin : "null";
const cors = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function vk(path: string, params: Record<string, string>) {
  const resp = await fetch("https://id.vk.ru" + path, { method: "POST", body: new URLSearchParams(params) });
  const data = await resp.json();
  if (!resp.ok || data.error) throw new Error("VK " + path + ": " + (data.error_description || data.error || resp.status));
  return data;
}

async function admin(path: string, body?: unknown) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const resp = await fetch(env("SUPABASE_URL") + path, {
    method: body ? "POST" : "GET",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await resp.text();
  return { ok: resp.ok, data: text ? JSON.parse(text) : null };
}
const must = (r: { ok: boolean; data: any }) => {
  if (!r.ok) throw new Error(JSON.stringify(r.data));
  return r.data;
};

Deno.serve(async (req: Request) => {
  const resp = await handle(req);
  if (req.headers.get("Origin") === APP_ORIGIN) resp.headers.set("Access-Control-Allow-Origin", APP_ORIGIN);
  resp.headers.set("Vary", "Origin");
  return resp;
});

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { code: "vk_failed" });
  try {
    // Технические работы: никого не впускаем (супер-администратор входит по паролю).
    const lock = await admin("/rest/v1/rpc/get_app_lock", {});
    if (lock.ok && lock.data?.locked) return reply(423, { code: "maintenance" });

    const { code, device_id, state, code_verifier, redirect_uri, accept, link, provider } = await req.json();
    if (!code || !device_id || !state || !code_verifier || redirect_uri !== SITE) return reply(400, { code: "vk_failed" });

    const client_id = env("VK_APP_ID");
    const params: Record<string, string> = { grant_type: "authorization_code", code, device_id, state, code_verifier, redirect_uri, client_id };
    if (env("VK_SERVICE_TOKEN")) params.service_token = env("VK_SERVICE_TOKEN");
    const token = await vk("/oauth2/auth", params);
    const { user } = await vk("/oauth2/user_info", { client_id, access_token: token.access_token });
    const vkId = String(user?.user_id ?? "");
    if (!vkId) return reply(400, { code: "vk_failed" });

    if (link === true) {
      // Привязка: кто вошёл в дневник, проверяем по его токену, а не по данным из запроса.
      const key = env("SUPABASE_SERVICE_ROLE_KEY");
      const me = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
        headers: { apikey: key, Authorization: req.headers.get("Authorization") ?? "" },
      });
      if (!me.ok) return reply(401, { code: "session_expired" });
      const result = must(await admin("/rest/v1/rpc/vk_attach_user", {
        p_vk_id: vkId, p_user: (await me.json()).id, p_provider: provider === "ok_ru" ? "ok_ru" : "vkid",
      }));
      if (result !== "ok") return reply(409, { code: result });
      return reply(200, { linked: true });
    }

    let email: string;
    const found = must(await admin("/rest/v1/rpc/vk_find_user", { p_vk_id: vkId }));
    if (found) {
      email = must(await admin("/auth/v1/admin/users/" + found)).email;
    } else {
      // Новый аккаунт — только с отмеченным согласием с документами.
      if (accept !== true) return reply(403, { code: "consent_required" });
      // Без почты от ВК заводим служебный адрес. С чужим аккаунтом по совпадению почты не объединяем.
      email = (user.email || `vk${vkId}.${crypto.randomUUID().slice(0, 8)}@vk.teacher.nmchv.ru`).toLowerCase();
      if (must(await admin("/rest/v1/rpc/email_blocked", { p_email: email }))) return reply(403, { code: "email_blocked" });
      const created = await admin("/auth/v1/admin/users", {
        email,
        email_confirm: true,
        user_metadata: {
          display_name: [user.first_name, user.last_name].filter(Boolean).join(" "),
          agreements_accepted_at: new Date().toISOString(),
        },
      });
      if (!created.ok) {
        if (/email_exists|already/.test(JSON.stringify(created.data))) return reply(409, { code: "vk_email_taken" });
        must(created);
      }
      must(await admin("/rest/v1/rpc/vk_link_user", { p_vk_id: vkId, p_user: created.data.id }));
    }
    const link = must(await admin("/auth/v1/admin/generate_link", { type: "magiclink", email }));
    return reply(200, { token_hash: link.hashed_token ?? link.properties?.hashed_token });
  } catch (err) {
    console.error(err);
    return reply(502, { code: "vk_failed" });
  }
}
