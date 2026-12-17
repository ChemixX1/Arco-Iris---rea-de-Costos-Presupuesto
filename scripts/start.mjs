import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildElectron } from './build-electron.mjs';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const rootDir = fileURLToPath(new URL('..', import.meta.url));

async function startApp() {
  process.chdir(rootDir);
  await buildElectron();

  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;

  const child = spawn(String(electronPath), [rootDir], {
    cwd: rootDir,
    stdio: 'inherit',
    env,
  });

  child.on('close', (code) => {
    process.exit(code ?? 0);
  });
}

startApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
