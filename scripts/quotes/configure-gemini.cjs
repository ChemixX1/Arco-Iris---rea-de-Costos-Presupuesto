// La clave entra por la terminal sin eco. No se pasa por argumentos ni archivos de texto.
const path = require('node:path');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');

function currentProfile(app) {
  return path.join(app.getPath('appData'), 'Arco Iris');
}

async function configure() {
  const { app, safeStorage } = require('electron');
  app.setName('Arco Iris');
  const profile = currentProfile(app);
  app.disableHardwareAcceleration();
  require('node:fs').mkdirSync(profile, { recursive: true });
  app.setPath('userData', profile);
  await app.whenReady();
  const target = path.join(profile, 'gemini.bin');
  if (!safeStorage.isEncryptionAvailable()) throw Error('No está disponible el cifrado del equipo.');
  const check = process.argv.includes('--check');
  let key;
  if (check) {
    key = safeStorage.decryptString(await fs.readFile(target));
  } else {
    key = process.env.ARCO_GEMINI_INPUT;
    delete process.env.ARCO_GEMINI_INPUT;
  }
  if (!key || !/^[A-Za-z0-9._-]{20,256}$/.test(key)) throw Error('Revisa el formato de la clave.');
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
    headers: { 'x-goog-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error('No se pudo validar la clave con Gemini. HTTP', response.status);
    app.exit(1);
    return;
  }
  const { models } = await response.json();
  const available = models.filter(m => m.supportedGenerationMethods?.includes('generateContent'))
    .map(m => m.name).filter(name => /helium|flash/.test(name));
  console.log('Acceso a Gemini verificado.', available.slice(0, 12).join(' '));
  if (check) {
    const probe = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: '{"headers":1,"normalize":1}' }] }],
        tools: [{ functionDeclarations: [{
          name: 'repair_excel',
          parameters: { type: 'OBJECT', required: ['tools'], properties: {
            tools: { type: 'ARRAY', items: { type: 'STRING', enum: ['headers', 'normalize'] } },
          } },
        }] }],
        toolConfig: { functionCallingConfig: { mode: 'ANY' } },
        generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: 'LOW' } },
      }),
    });
    const result = await probe.json().catch(() => null);
    const call = result?.candidates?.[0]?.content?.parts?.find(part => part?.functionCall)?.functionCall;
    if (!probe.ok || call?.name !== 'repair_excel' || !Array.isArray(call.args?.tools)) {
      console.error('Gemini no pudo seleccionar correcciones. HTTP', probe.status);
      app.exit(1);
      return;
    }
    console.log('Corrección de cotizaciones con Gemini verificada.');
  }
  if (!check) {
    app.setPath('userData', profile);
    const encrypted = safeStorage.encryptString(key);
    if (safeStorage.decryptString(encrypted) !== key) throw Error('No se pudo comprobar el cifrado.');
    const temp = target + '.' + process.pid + '.tmp';
    await fs.writeFile(temp, encrypted, { flag: 'wx', mode: 0o600 });
    await fs.rename(temp, target);
    console.log('Clave guardada con cifrado en el perfil de la aplicación.');
  }
  app.exit(0);
}

function run(key) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  if (key) env.ARCO_GEMINI_INPUT = key;
  const child = spawn(require('electron'), [__filename, ...(key ? [] : ['--check'])], {
    env, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}

if (process.versions.electron) {
  configure().catch(error => {
    const reason = error.code || error.cause?.code || error.name;
    console.error('No se pudo configurar Gemini.', reason,
      /^(No está disponible|Revisa el formato|No se pudo comprobar)/.test(error.message) ? error.message : '');
    require('electron').app.exit(1);
  });
} else if (process.argv.includes('--check')) {
  run();
} else if (!process.stdin.isTTY) {
  console.error('Abre una terminal interactiva para configurar la clave.');
  process.exitCode = 1;
} else {
  const input = process.stdin;
  input.setRawMode(true);
  input.setEncoding('utf8');
  let value = '';
  function read(data) {
    for (const ch of data) {
      if (ch === '\r' || ch === '\n' || ch === '\x03') {
        input.removeListener('data', read);
        input.setRawMode(false);
        input.pause();
        console.log();
        if (ch !== '\x03' && value.trim()) run(value.trim());
        else process.exitCode = 1;
        return;
      }
      if (ch === '\x7f' || ch === '\b') value = value.slice(0, -1);
      else if (ch >= ' ' && value.length < 257) value += ch;
    }
  }
  input.on('data', read);
  console.log('Clave de Gemini (entrada oculta). Pulsa Enter para verificar y guardar.');
}
