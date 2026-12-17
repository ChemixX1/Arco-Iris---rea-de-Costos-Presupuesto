import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildElectron } from './build-electron.mjs';

const require = createRequire(import.meta.url);
const electronPath = require('electron');

async function startApp() {
  await buildElectron();

  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;

  const child = spawn(String(electronPath), ['.'], {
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
