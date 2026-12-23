const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const svgPath = process.argv[2];
const pngPath = process.argv[3];

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: {
      offscreen: false,
      sandbox: true,
    },
  });

  const svg = readFileSync(path.resolve(svgPath), 'utf8');
  const html = `<!doctype html>
<html>
  <head>
    <style>
      html, body { margin: 0; width: 512px; height: 512px; background: transparent; overflow: hidden; }
      svg { display: block; width: 512px; height: 512px; }
    </style>
  </head>
  <body>${svg.replace(/^<\\?xml[^>]*>/, '')}</body>
</html>`;

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((resolve) => setTimeout(resolve, 250));
  const image = await win.webContents.capturePage();
  writeFileSync(path.resolve(pngPath), image.resize({ width: 512, height: 512 }).toPNG());
  writeFileSync(path.resolve(pngPath.replace(/\.png$/i, '-256.png')), image.resize({ width: 256, height: 256 }).toPNG());
  win.destroy();
  app.quit();
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
