/* Общий подвал сайтов nmchv для статичных страниц: <nmchv-footer></nmchv-footer>.
   Ссылки внутри тега образуют первый столбик, атрибут site-title задаёт его название.
   Стили изолированы (Shadow DOM) и берут цвета из токенов сайта, если они есть. */
(() => {
  if (customElements.get('nmchv-footer')) return;

  // Общие для всех сайтов столбики: меняются здесь.
  const COLUMNS = [
    ['Сервисы', [
      ['Дневник учителя', 'https://www.teacher.nmchv.ru'],
      ['Геотренажер', 'https://www.geotrainer.nmchv.ru'],
      ['Тьюторская платформа', 'https://www.tutor.nmchv.ru'],
      ['Exam trainer', 'https://www.exam.nmchv.ru'],
      ['Учебные материалы', 'https://www.wiki.nmchv.ru'],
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
      position: relative;
      padding-block: 48px;
      border-top: 1px solid var(--color-border, #292e38);
      background:
        linear-gradient(180deg, color-mix(in srgb, var(--color-accent, #5b8def) 9%, transparent), transparent 70%),
        var(--color-background, #08090b);
      color: var(--color-text-secondary, #969eab);
      font-size: var(--fs-small, 0.875rem);
      line-height: 1.6;
      text-align: left;
    }
    footer::before {
      content: '';
      position: absolute;
      inset: -1px 0 auto;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--color-accent, #5b8def), var(--color-accent-hover, #a5c4ff), transparent);
    }
    .wrap { box-sizing: border-box; max-width: calc(1200px + var(--gutter, clamp(20px, 5vw, 56px)) * 2); margin-inline: auto; padding-inline: var(--gutter, clamp(20px, 5vw, 56px)); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 32px; padding-bottom: 32px; }
    h2, p, ul { margin: 0; padding: 0; }
    ul { list-style: none; }
    h2 { margin-bottom: 12px; font-size: var(--fs-small, 0.875rem); font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: var(--color-accent, #5b8def); }
    a { color: inherit; text-decoration: none; transition: color 0.25s ease; }
    a:hover { color: var(--color-accent-hover, #a5c4ff); }
    li a { display: inline-flex; align-items: center; min-height: 36px; }
    .bottom { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 24px; padding-top: 24px; border-top: 1px solid var(--color-border, #292e38); }
    .bottom a { color: var(--color-accent-hover, #a5c4ff); font-weight: 600; }
    @media (max-width: 700px) { li a { min-height: 44px; } }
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
