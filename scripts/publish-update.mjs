import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const packagePath = path.join(rootDir, 'package.json');

function run(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: true,
      env,
    });
    child.on('exit', code => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} falló con código ${code}.`));
    });
  });
}

function bumpPatch(version) {
  const parts = String(version).split('.').map(part => Number(part));
  if (parts.length !== 3 || parts.some(part => !Number.isInteger(part) || part < 0)) {
    throw new Error(`Versión no válida: ${version}`);
  }
  parts[2] += 1;
  return parts.join('.');
}

async function githubToken() {
  if (process.env.GH_TOKEN?.trim()) return process.env.GH_TOKEN.trim();
  if (process.env.GITHUB_TOKEN?.trim()) return process.env.GITHUB_TOKEN.trim();
  return new Promise(resolve => {
    const child = spawn('git', ['credential', 'fill'], {
      cwd: rootDir,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    let output = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve('');
    }, 8000);
    child.stdout.on('data', chunk => { output += chunk; });
    child.on('exit', () => {
      clearTimeout(timer);
      const password = output.split(/\r?\n/).find(line => line.startsWith('password='))?.slice(9).trim();
      resolve(password || '');
    });
    child.stdin.end('protocol=https\nhost=github.com\n\n');
  });
}

const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
if (!process.argv.includes('--primera')) {
  pkg.version = bumpPatch(pkg.version);
  writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
}
console.log(`Publicando Arco Iris ${pkg.version}...`);

const token = await githubToken();
if (!token) {
  throw new Error('Falta el acceso a GitHub para publicar. Inicia sesión en GitHub e inténtalo de nuevo.');
}

await run('npm', ['run', 'build']);
await run('node', ['scripts/prepare-python.mjs']);

const tag = `v${pkg.version}`;
await run('git', ['tag', '-f', tag]);
await run('git', ['push', 'origin', tag]);

await run('npx', ['electron-builder', '--win', 'nsis', '--x64', '--publish', 'always'], {
  ...process.env,
  GH_TOKEN: token,
  GITHUB_TOKEN: token,
});

const installer = path.join(rootDir, 'release', 'Arco Iris.exe');
if (!existsSync(installer)) throw new Error('No se generó el instalador Arco Iris.exe.');
mkdirSync(path.join(rootDir, 'Version'), { recursive: true });
copyFileSync(installer, path.join(rootDir, 'Version', 'Arco Iris.exe'));

console.log(`Actualización ${pkg.version} publicada. El otro equipo la recibirá al abrir Arco Iris.`);
