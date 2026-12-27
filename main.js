const { app, BrowserWindow } = require('electron');

/* Приложение открывает сам сайт, поэтому всегда показывает актуальную версию.
   После первого запуска работает и без интернета — за это отвечает sw.js. */
const SITE = 'https://www.teacher.nmchv.ru/';
const OFFLINE = '<meta charset="utf-8"><body style="font:16px system-ui;background:#08090b;color:#f2f4f7;text-align:center;padding:64px 24px">'
  + '<h2>Нет связи</h2><p>Для первого запуска нужен интернет.</p>'
  + '<p><a style="color:#5b8def" href="' + SITE + '">Попробовать снова</a></p>';

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    autoHideMenuBar: true,
    backgroundColor: '#08090b',
    webPreferences: {
      contextIsolation: true,
      sandbox: true
    }
  });
  win.webContents.on('did-fail-load', (event, code, description, url, isMainFrame) => {
    if (isMainFrame && code !== -3) win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OFFLINE));
  });
  win.loadURL(SITE);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
