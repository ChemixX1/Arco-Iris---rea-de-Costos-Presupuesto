import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rootDir = fileURLToPath(new URL('..', import.meta.url));
const publicDir = path.join(rootDir, 'public');
const buildDir = path.join(rootDir, 'build');

function loadLogoData() {
  const source = readFileSync(path.join(rootDir, 'src/assets/logoVectorData.ts'), 'utf8');
  const json = source
    .replace(/^[\s\S]*?export const LOGO_VECTOR_DATA = /, '')
    .replace(/\s*as const;\s*$/, '');
  return Function(`return (${json});`)();
}

function buildIconSvg(logo) {
  const onDarkBars = ['#B8C2CC', '#D6DEE8', '#F3F6FA'];
  const gradients = logo.rainbowBands.map((band) => `
      <linearGradient id="${band.id}" gradientUnits="userSpaceOnUse" x1="205" y1="138" x2="505" y2="152">
        ${band.stops.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}" />`).join('')}
      </linearGradient>`).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="72" ry="72" fill="#000000"/>
  <svg x="16" y="118" width="480" height="248" viewBox="105.5 70 430 222" preserveAspectRatio="xMidYMid meet">
    <defs>
      <clipPath id="rainbow-clip"><path d="${logo.rainbowClipD}"/></clipPath>
      ${gradients}
    </defs>
    <g transform="translate(214 150) scale(1.32) translate(-214 -150)">
      ${logo.greyBars.map((bar, index) => `<path d="${bar.d}" fill="${onDarkBars[index]}"/>`).join('\n      ')}
    </g>
    <g clip-path="url(#rainbow-clip)">
      ${logo.rainbowBands.map((band) => `<path d="${band.d}" fill="url(#${band.id})"/>`).join('\n      ')}
    </g>
    <g fill="#FFFFFF" transform="translate(0 16)">
      ${logo.arcoIrisLetters.map((letter) => `<path d="${letter.d}"/>`).join('\n      ')}
    </g>
    <g fill="#D6DEE8" transform="translate(0 16)">
      ${logo.maquiserviciosLetters.map((letter) => `<path d="${letter.d}"/>`).join('\n      ')}
    </g>
  </svg>
</svg>
`;
}

function pngToIco(pngBuffer, size = 256) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuffer]);
}

function rasterizeWithElectron(svgPath, pngPath) {
  const electronPath = require('electron');
  const runner = path.join(rootDir, 'scripts/raster-app-icon.cjs');
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(String(electronPath), [runner, svgPath, pngPath], {
      cwd: rootDir,
      stdio: 'inherit',
      env,
    });
    child.on('exit', (code) => {
      if (code === 0 && existsSync(pngPath)) resolve();
      else reject(new Error(`No se pudo rasterizar el icono (código ${code}).`));
    });
  });
}

mkdirSync(publicDir, { recursive: true });
mkdirSync(buildDir, { recursive: true });

const svg = buildIconSvg(loadLogoData());
const svgPath = path.join(publicDir, 'icon.svg');
const pngPath = path.join(publicDir, 'icon.png');
writeFileSync(svgPath, svg);

await rasterizeWithElectron(svgPath, pngPath);

const png256Path = pngPath.replace(/\.png$/i, '-256.png');
const png = readFileSync(existsSync(png256Path) ? png256Path : pngPath);
const ico = pngToIco(png, 256);
writeFileSync(path.join(publicDir, 'icon.ico'), ico);
writeFileSync(path.join(buildDir, 'icon.ico'), ico);
writeFileSync(path.join(buildDir, 'icon.png'), png);

console.log('Icono de aplicación generado en public/icon.png, public/icon.ico y build/icon.ico');
