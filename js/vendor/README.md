# Сторонние библиотеки

Лежат здесь целиком, без CDN: дневник работает без интернета.

| Файл | Что это | Версия | Лицензия |
|---|---|---|---|
| `pdf.min.js`, `pdf.worker.min.js`, `pdfjs-wasm/` | PDF.js (Mozilla) — показ PDF на странице. Это `legacy`-сборка из npm-пакета `pdfjs-dist` (работает и в старых браузерах); файлы `.mjs` переименованы в `.js`, чтобы любой хостинг отдавал их с правильным типом | 6.5.438 | Apache-2.0 (`pdfjs-LICENSE`, `pdfjs-wasm/LICENSE_*`) |
| `mammoth.browser.min.js` | mammoth — показ Word (.docx) как текста с таблицами и картинками | 1.13.1 | BSD-2-Clause (`mammoth-LICENSE`) |
| `jspdf.umd.min.js`, `html2canvas.min.js` | сохранение печатных форм в PDF | — | MIT |

Загружаются по требованию из `js/12b-file-viewer.js` (только когда открывают файл).

Обновление PDF.js: `npm i pdfjs-dist`, затем скопировать `legacy/build/pdf.min.mjs` → `pdf.min.js`,
`legacy/build/pdf.worker.min.mjs` → `pdf.worker.min.js`, а из `wasm/` — `jbig2.wasm`, `openjpeg.wasm`,
`qcms_bg.wasm` и лицензии. После этого поднять `FV_VER` в `js/12b-file-viewer.js`.

- `vkid-sdk.js` — @vkid/sdk 2.6.14 (`dist-sdk/umd/index.js`), лицензия MIT в `vkid-sdk-LICENSE`. Кнопки входа VK ID и Одноклассников.
