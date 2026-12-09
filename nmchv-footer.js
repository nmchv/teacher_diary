/* Подвал сайта: <nmchv-footer></nmchv-footer>.
   Одна компактная строка и окно «Документация и связь».
   Стили изолированы (Shadow DOM) и берут цвета из токенов сайта, если они есть. */
(() => {
  if (customElements.get('nmchv-footer')) return;

  const OWNER = 'Немичев Алексей';
  const START = 2026;
  const LINKS = [
    ['nmchv.ru', 'https://www.nmchv.ru'],
    ['Геотренажер', 'https://www.geotrainer.nmchv.ru'],
  ];
  const DOCS = [
    ['Что это', 'Дневник учителя: расписание, классы и ученики, уроки с оценками и посещаемостью, планирование, материалы, статистика и ведомости. Есть режим репетитора.'],
    ['Где лежат данные', 'Записи хранятся в этом браузере на этом устройстве. Если очистить данные сайта, они пропадут.'],
    ['Резервная копия', 'В разделе «Резервное копирование» скачайте файл со всеми данными. Через импорт его можно восстановить, в том числе на другом устройстве.'],
    ['Темы', 'Тема оформления выбирается кнопкой в шапке сайта.'],
  ];
  const CONTACTS = [
    ['Telegram', 'https://t.me/a_nemichev'],
    ['Жалобы и предложения', 'https://www.forms.nmchv.ru/?assistant=support'],
    ['GitHub', 'https://github.com/nmchv'],
  ];

  const CSS = `
    :host { display: block; }
    footer {
      display: flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 18px;
      padding: 6px 16px;
      border-top: 1px solid var(--color-border, #292e38);
      background: var(--footer-bg, transparent);
      color: var(--color-text-secondary, #969eab);
      font-size: 0.75rem; line-height: 1.5;
    }
    p, h2, h3, ul { margin: 0; padding: 0; }
    nav { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: 14px; }
    a, button { color: inherit; font: inherit; text-decoration: none; cursor: var(--footer-pointer, pointer); transition: color 0.2s ease; }
    button { padding: 0; border: 0; background: none; }
    a:hover, button:hover { color: var(--color-accent, #5b8def); }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--color-accent, #5b8def); outline-offset: 2px; border-radius: 3px; }
    footer a, footer button { padding-block: 4px; }
    .docs { padding-left: 14px; border-left: 1px solid var(--color-border, #292e38); }
    .up { padding-inline: 10px; border: 1px solid var(--color-border, #292e38); border-radius: 999px; }
    @media (max-width: 480px) { footer, nav { column-gap: 12px; } .docs { padding-left: 10px; } .up span { display: none; } }

    dialog {
      box-sizing: border-box; width: min(460px, calc(100vw - 32px)); max-height: min(90vh, 680px); overflow: auto;
      padding: 20px 22px; border: 1px solid var(--color-border, #292e38); border-radius: 14px;
      background: var(--header-bg, #111318); color: var(--color-text-primary, #f2f4f7);
      font-size: 0.875rem; line-height: 1.55; text-align: left; cursor: var(--cur, auto);
    }
    dialog::backdrop { background: rgb(0 0 0 / .45); }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    h2 { font-size: 1.05rem; }
    h3 { margin-top: 14px; font-size: inherit; }
    .close { width: 30px; height: 30px; font-size: 1.3rem; line-height: 1; }
    ul { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; list-style: none; }
    li a { display: inline-block; padding: 5px 12px; border: 1px solid var(--color-border, #292e38); border-radius: 999px; }
  `;

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  const link = ([label, href]) =>
    el('a', { href, textContent: label, target: '_blank', rel: 'noopener noreferrer' });

  const toTop = () => {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
    // рабочая область дневника может прокручиваться отдельно от страницы
    document.querySelector('.main')?.scrollTo({ top: 0, behavior });
  };

  class NmchvFooter extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const now = new Date().getFullYear();
      const years = now > START ? `${START}–${now}` : `${START}`;

      const close = el('button', { type: 'button', className: 'close', textContent: '×', ariaLabel: 'Закрыть' });
      const dialog = el('dialog', {},
        el('div', { className: 'head' }, el('h2', { id: 'docs-title', textContent: 'Документация и связь' }), close),
        ...DOCS.flatMap(([title, text]) => [el('h3', { textContent: title }), el('p', { textContent: text })]),
        el('h3', { textContent: 'Связь с администратором' }),
        el('p', { textContent: `Администратор сайта: ${OWNER}. Пишите об ошибках, вопросах и идеях.` }),
        el('ul', {}, ...CONTACTS.map((item) => el('li', {}, link(item)))));
      dialog.setAttribute('aria-labelledby', 'docs-title');
      close.addEventListener('click', () => dialog.close());
      // щелчок по затемнению вокруг окна закрывает его
      dialog.addEventListener('click', (event) => {
        const box = dialog.getBoundingClientRect();
        const outside = event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom;
        if (event.target === dialog && outside) dialog.close();
      });

      const docs = el('button', { type: 'button', className: 'docs', textContent: 'Документация и связь' });
      docs.setAttribute('aria-haspopup', 'dialog');
      docs.addEventListener('click', () => dialog.showModal());

      const up = el('button', { type: 'button', className: 'up', textContent: '↑' });
      up.append(el('span', { textContent: ' Наверх' }));
      up.ariaLabel = 'Наверх';
      up.addEventListener('click', toTop);

      this.attachShadow({ mode: 'open' }).append(
        el('style', { textContent: CSS }),
        el('footer', {},
          el('p', { textContent: `© ${years} ${OWNER}. Все права защищены.` }),
          el('nav', { ariaLabel: 'Ссылки в подвале' }, ...LINKS.map(link), docs, up)),
        dialog);
    }
  }

  customElements.define('nmchv-footer', NmchvFooter);
})();
