/* Общий подвал сайтов nmchv для статичных страниц: <nmchv-footer></nmchv-footer>.
   Ссылки внутри тега образуют первый столбик, атрибут site-title задаёт его название.
   Стили изолированы (Shadow DOM) и берут цвета из токенов сайта, если они есть. */
(() => {
  if (customElements.get('nmchv-footer')) return;

  // Общие для всех сайтов столбики: меняются здесь.
  const COLUMNS = [
    ['Сервисы', [
      ['Персональный сайт автора', 'https://www.nmchv.ru'],
      ['Геотренажер', 'https://www.geotrainer.nmchv.ru'],
      ['Тьюторская платформа', 'https://www.tutor.nmchv.ru'],
      ['Формы и тесты', 'https://www.forms.nmchv.ru'],
      ['Авторские учебные материалы', 'https://www.wiki.nmchv.ru'],
    ]],
    ['Помощь и связь', [
      ['Жалобы и предложения', 'https://www.forms.nmchv.ru/?assistant=support'],
      ['Telegram', 'https://t.me/a_nemichev'],
      ['GitHub', 'https://github.com/nmchv'],
    ]],
  ];
  const OWNER = 'Немичев Алексей';
  const START = 2026;

  const CSS = `
    :host { display: block; }
    footer {
      padding-block: 12px;
      border-top: 1px solid var(--color-border, #292e38);
      background: var(--footer-bg, transparent);
      color: var(--color-text-secondary, #969eab);
      font-size: 0.75rem;
      line-height: 1.5;
      text-align: left;
    }
    .wrap { box-sizing: border-box; max-width: calc(1200px + var(--gutter, clamp(20px, 5vw, 56px)) * 2); margin-inline: auto; padding-inline: var(--gutter, clamp(20px, 5vw, 56px)); }
    .grid { display: grid; gap: 2px; padding-bottom: 8px; }
    nav { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 16px; }
    h2, p, ul { margin: 0; padding: 0; }
    ul { display: flex; flex-wrap: wrap; column-gap: 16px; list-style: none; }
    h2 { min-width: 120px; font-size: inherit; font-weight: 600; }
    a { color: inherit; text-decoration: none; transition: color 0.25s ease; }
    a:hover { color: var(--color-accent, #5b8def); }
    li a { display: inline-block; padding-block: 3px; }
    .bottom { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; padding-top: 8px; border-top: 1px solid var(--color-border, #292e38); }
    .bottom a { font-weight: 600; }
    @media (max-width: 700px) { h2 { width: 100%; } li a { padding-block: 3px; } }
  `;

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  const link = ([label, href]) => {
    const a = el('a', { href, textContent: label });
    if (a.protocol.startsWith('http') && a.host !== location.host) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    return a;
  };

  const column = ([title, links]) => {
    const nav = el('nav', {},
      el('h2', { textContent: title }),
      el('ul', {}, ...links.map((item) => el('li', {}, link(item)))));
    nav.setAttribute('aria-label', title);
    return nav;
  };

  class NmchvFooter extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const own = Array.from(this.querySelectorAll('a'), (a) => [a.textContent.trim(), a.getAttribute('href')]);
      const columns = own.length ? [[this.getAttribute('site-title') || document.title, own], ...COLUMNS] : COLUMNS;

      const now = new Date().getFullYear();
      const years = now > START ? `${START}–${now}` : `${START}`;

      this.attachShadow({ mode: 'open' }).append(
        el('style', { textContent: CSS }),
        el('footer', {}, el('div', { className: 'wrap' },
          el('div', { className: 'grid' }, ...columns.map(column)),
          el('div', { className: 'bottom' },
            el('p', {}, 'Экосистема ', link(['nmchv', 'https://www.nmchv.ru'])),
            el('p', { textContent: `© ${years} ${OWNER}. Все права защищены.` })))));
    }
  }

  customElements.define('nmchv-footer', NmchvFooter);
})();
