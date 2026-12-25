import { createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const vendorDir = path.join(rootDir, 'vendor', 'python');
const pythonExe = path.join(vendorDir, 'python.exe');
const version = '3.12.10';
const zipName = `python-${version}-embed-amd64.zip`;
const zipUrl = `https://www.python.org/ftp/python/${version}/${zipName}`;
const zipPath = path.join(rootDir, 'vendor', zipName);

function writePathFile() {
  writeFileSync(path.join(vendorDir, 'python312._pth'), [
    'python312.zip',
    '.',
    '../src/components/Script Cotizaciones',
    '../src/components/Script Cotizaciones/.deps',
    '../../src/components/Script Cotizaciones',
    '../../src/components/Script Cotizaciones/.deps',
    '../scripts/formats',
    '../scripts/quotes',
    '../../scripts/formats',
    '../../scripts/quotes',
    'import site',
    '',
  ].join('\n'));
}

if (existsSync(pythonExe)) {
  writePathFile();
  console.log('Python 3.12 embebido ya está preparado.');
  process.exit(0);
}

mkdirSync(path.join(rootDir, 'vendor'), { recursive: true });
console.log(`Descargando Python ${version} embebido...`);
const response = await fetch(zipUrl);
if (!response.ok || !response.body) {
  throw new Error(`No se pudo descargar Python ${version} (${response.status}).`);
}
await pipeline(response.body, createWriteStream(zipPath));

if (existsSync(vendorDir)) rmSync(vendorDir, { recursive: true, force: true });
mkdirSync(vendorDir, { recursive: true });
execFileSync('powershell.exe', [
  '-NoProfile',
  '-Command',
  `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${vendorDir.replace(/'/g, "''")}' -Force`,
], { stdio: 'inherit' });

if (!existsSync(pythonExe)) {
  const nested = readdirSync(vendorDir).find(name => existsSync(path.join(vendorDir, name, 'python.exe')));
  if (!nested) throw new Error('El paquete de Python embebido no contiene python.exe.');
}

writePathFile();
rmSync(zipPath, { force: true });
console.log('Python 3.12 embebido listo en vendor/python.');
