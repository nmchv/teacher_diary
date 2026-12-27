package com.teacherdiary.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/* Дневник целиком лежит в assets/www и открывается с внутреннего адреса: сайт для запуска не нужен.
   Сборка идёт через dx, поэтому без лямбд. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String BASE = "https://" + HOST + "/";
    private static final String START = BASE + "m/index.html";
    private static final String SITE_HOST = "www.teacher.nmchv.ru";
    private static final int PICK = 1;
    private static final int SAVE = 2;

    private WebView web;
    private WebView printView;
    private ValueCallback<Uri[]> picker;
    private byte[] pending;
    private boolean signingIn; /* идёт вход через VK ID: его страницы открываем внутри приложения */

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff08090b);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new Bridge(), "TDAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    private static boolean isAuthHost(String host) {
        if (host == null) return false;
        String[] domains = {"vk.ru", "vk.com", "ok.ru", "mail.ru"};
        for (String d : domains) {
            if (host.equals(d) || host.endsWith("." + d)) return true;
        }
        return false;
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            return HOST.equals(url.getHost()) ? asset(url.getPath()) : null;
        }

        /* без @Override: метод появился в API 24, а собираем с android.jar 23 */
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String scheme = url.getScheme();
            String host = url.getHost();
            if (HOST.equals(host)) {
                signingIn = false;
                return false;
            }
            if ("blob".equals(scheme) || "about".equals(scheme)) return false;
            if ("https".equals(scheme)) {
                if ("id.vk.ru".equals(host) && "/authorize".equals(url.getPath())) signingIn = true;
                if (signingIn && SITE_HOST.equals(host)) {
                    /* VK вернул на сайт с кодом входа — отдаём его встроенному дневнику */
                    signingIn = false;
                    String query = url.getEncodedQuery();
                    view.loadUrl(query == null ? START : START + "?" + query);
                    return true;
                }
                if (signingIn && isAuthHost(host)) return false;
            }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (Exception e) {
                toastNow("Нет приложения, чтобы открыть ссылку");
            }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picker != null) picker.onReceiveValue(null);
            picker = callback;
            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                startActivityForResult(intent, PICK);
            } catch (Exception e) {
                picker.onReceiveValue(null);
                picker = null;
            }
            return true;
        }
    }

    private WebResourceResponse asset(String path) {
        String name = path == null ? "" : path.replaceFirst("^/+", "");
        if (name.isEmpty() || name.endsWith("/")) name += "index.html";
        try {
            InputStream in = getAssets().open("www/" + name);
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime(name), "UTF-8", 200, "OK", headers, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String name) {
        String ext = name.substring(name.lastIndexOf('.') + 1);
        if (ext.equals("html")) return "text/html";
        if (ext.equals("js") || ext.equals("mjs")) return "application/javascript";
        if (ext.equals("css")) return "text/css";
        if (ext.equals("json") || ext.equals("webmanifest")) return "application/json";
        if (ext.equals("svg")) return "image/svg+xml";
        if (ext.equals("png")) return "image/png";
        if (ext.equals("wasm")) return "application/wasm";
        if (ext.equals("md")) return "text/plain";
        return "application/octet-stream";
    }

    private void toastNow(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    /* Мост доступен только самому дневнику, а не страницам входа ВК. */
    private boolean local() {
        String url = web.getUrl();
        return url != null && url.startsWith(BASE);
    }

    private class Bridge {
        @JavascriptInterface
        public void saveFile(final String name, final String type, final String base64) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (!local()) return;
                    pending = Base64.decode(base64, Base64.DEFAULT);
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(type.split(";")[0]);
                    intent.putExtra(Intent.EXTRA_TITLE, name);
                    try {
                        startActivityForResult(intent, SAVE);
                    } catch (Exception e) {
                        toastNow("Не найдено приложение для сохранения файлов");
                    }
                }
            });
        }

        @JavascriptInterface
        public void print(final String html) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (!local()) return;
                    printView = new WebView(MainActivity.this);
                    printView.setWebViewClient(new WebViewClient() {
                        @Override
                        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                            Uri url = request.getUrl();
                            return HOST.equals(url.getHost()) ? asset(url.getPath()) : null;
                        }

                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                            manager.print("Дневник учителя", view.createPrintDocumentAdapter("Дневник учителя"),
                                    new PrintAttributes.Builder().build());
                        }
                    });
                    printView.loadDataWithBaseURL(BASE, html, "text/html", "UTF-8", null);
                }
            });
        }

        @JavascriptInterface
        public void toast(final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (local()) toastNow(text);
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK && picker != null) {
            Uri[] uris = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    uris = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    uris = new Uri[]{data.getData()};
                }
            }
            picker.onReceiveValue(uris);
            picker = null;
        } else if (request == SAVE && pending != null) {
            if (result == RESULT_OK && data != null && data.getData() != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    out.write(pending);
                    toastNow("Файл сохранён");
                } catch (Exception e) {
                    toastNow("Не удалось сохранить файл");
                }
            }
            pending = null;
        }
    }

    @Override
    public void onBackPressed() {
        String close = "(function(){if(document.querySelector('dialog[open],.pe-open,#modal>*,.fv-overlay,.fv-back')"
                + "||document.documentElement.classList.contains('pe-open')){"
                + "if(document.documentElement.classList.contains('pe-open')&&window.closePrintEditor){closePrintEditor();return true}"
                + "var t=document.activeElement||document.body;t.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));"
                + "var m=document.querySelector('#modal>*');if(m&&window.closeModal)closeModal();return true}return false})()";
        web.evaluateJavascript(close, new ValueCallback<String>() {
            public void onReceiveValue(String closed) {
                if ("true".equals(closed)) return;
                if (web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
