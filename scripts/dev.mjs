import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildElectron } from './build-electron.mjs';

const require = createRequire(import.meta.url);
const electronPath = require('electron');

async function startDev() {
  await buildElectron();

  const server = await createServer({
    configFile: 'vite.config.mts',
  });
  await server.listen();

  const devUrl = server.resolvedUrls?.local?.[0] || 'http://localhost:5173';
  console.log(`[Vite] Servidor activo en ${devUrl}`);

  const env = { ...process.env, VITE_DEV_SERVER_URL: devUrl };
  delete env.ELECTRON_RUN_AS_NODE;

  const electronProcess = spawn(String(electronPath), ['.'], {
    stdio: 'inherit',
    env,
  });

  electronProcess.on('close', async (code) => {
    await server.close();
    process.exit(code ?? 0);
  });
}

startDev().catch((err) => {
  console.error(err);
  process.exit(1);
});
