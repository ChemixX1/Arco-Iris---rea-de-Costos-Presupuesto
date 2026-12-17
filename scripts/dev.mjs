import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildElectron } from './build-electron.mjs';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const rootDir = fileURLToPath(new URL('..', import.meta.url));

async function startDev() {
  process.chdir(rootDir);
  await buildElectron();

  const server = await createServer({
    root: rootDir,
    configFile: path.join(rootDir, 'vite.config.mts'),
  });
  await server.listen();

  const devUrl = server.resolvedUrls?.local?.[0] || 'http://127.0.0.1:5173';
  console.log(`[Dev] Vite + HMR activo en ${devUrl}`);

  const env = { ...process.env, VITE_DEV_SERVER_URL: devUrl };
  delete env.ELECTRON_RUN_AS_NODE;

  const electronProcess = spawn(String(electronPath), [rootDir], {
    cwd: rootDir,
    stdio: 'inherit',
    env,
  });

  const shutdown = async () => {
    if (!electronProcess.killed) {
      electronProcess.kill();
    }
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  electronProcess.on('close', async (code) => {
    await server.close();
    process.exit(code ?? 0);
  });
}

startDev().catch((err) => {
  console.error(err);
  process.exit(1);
});
