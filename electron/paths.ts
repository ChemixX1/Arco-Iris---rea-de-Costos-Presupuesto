import { app } from 'electron';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export function projectRoot() {
  return app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
}

export function quotesRoot() {
  return path.join(projectRoot(), 'src', 'components', 'Script Cotizaciones');
}

export function scriptsRoot() {
  return path.join(projectRoot(), 'scripts');
}

export function uiIndexPath() {
  return path.join(__dirname, '../dist/index.html');
}

export function appIconCandidates() {
  const root = projectRoot();
  return [
    path.join(root, 'icon.ico'),
    path.join(root, 'build/icon.ico'),
    path.join(root, 'public/icon.ico'),
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../public/icon.ico'),
    path.join(__dirname, '../dist/icon.ico'),
    path.join(root, 'icon.png'),
    path.join(root, 'public/icon.png'),
    path.join(__dirname, '../public/icon.png'),
    path.join(__dirname, '../dist/icon.png'),
  ];
}

function python312FromLauncher() {
  try {
    const executable = execFileSync('py', ['-3.12', '-c', 'import sys; print(sys.executable)'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
    }).trim();
    return executable && existsSync(executable) ? executable : null;
  } catch {
    return null;
  }
}

export async function resolvePython(preferRuntime = false) {
  const venv = path.join(quotesRoot(), '.venv', 'Scripts', 'python.exe');
  if (!preferRuntime && existsSync(venv)) return venv;

  const runtime = path.join(app.getPath('home'), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'selected-framework');
  if (existsSync(runtime)) {
    const prefix = (await readFile(runtime, 'utf8')).trim();
    const python = path.join(prefix, 'dependencies', 'python', 'python.exe');
    if (existsSync(python)) return python;
  }

  const local312 = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe');
  if (existsSync(local312)) return local312;
  if (existsSync('C:\\Program Files\\Python312\\python.exe')) return 'C:\\Program Files\\Python312\\python.exe';

  const launched = python312FromLauncher();
  if (launched) return launched;
  if (existsSync(venv)) return venv;
  return 'python';
}
