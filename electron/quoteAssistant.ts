import { app, safeStorage } from 'electron';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AssistantTurn, RepairCounts, RepairTool } from '../src/quotes';

const models = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest'] as const;
const instructions = `Eres el asistente de Cotizaciones de Arco Iris. Responde en español claro y breve, en texto plano.
Ayuda con presupuestos, partidas, cantidades, precios unitarios, gastos generales, utilidad y preparación de archivos.
Para calcular, muestra las operaciones y pregunta por datos o unidades que falten. No inventes tasas, precios ni resultados.
En la aplicación se puede crear una cotización o completar una existente, cargar PDF o Excel, pulsar su nombre para verlo y preparar el envío.
Solo recibes el texto del chat. No puedes ver archivos ni consultar, cambiar o enviar datos al ERP. No pidas credenciales ni información confidencial.`;

const keyPattern = /^[A-Za-z0-9._-]{20,256}$/;
let migrating: Promise<void> | undefined;

function currentKeyFile() {
  return path.join(app.getPath('userData'), 'gemini.bin');
}

function legacyKeyDir() {
  return path.join(app.getPath('appData'), 'arco-iris-plataforma');
}

export async function runGeminiMigrateHelper() {
  // El cifrado de Electron queda ligado al perfil. Hay que abrir el perfil antiguo para leer la clave.
  app.setPath('userData', legacyKeyDir());
  await app.whenReady();
  try {
    const key = safeStorage.decryptString(await readFile(path.join(legacyKeyDir(), 'gemini.bin')));
    if (keyPattern.test(key)) {
      process.stdout.write('ARCO_GEMINI:' + key, () => app.exit(0));
      return;
    }
    process.exitCode = 1;
  } catch {
    process.exitCode = 1;
  }
  app.exit(process.exitCode ?? 0);
}

function readLegacyKey() {
  return new Promise<string>(resolve => {
    const args = process.defaultApp
      ? [path.resolve(process.argv[1] ?? '.'), '--arco-migrate-gemini']
      : ['--arco-migrate-gemini'];
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(process.execPath, args, {
      stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, env,
    });
    let output = '';
    const timer = setTimeout(() => { child.kill(); resolve(''); }, 8000);
    child.stdout.on('data', chunk => { output += chunk; });
    child.on('exit', () => {
      clearTimeout(timer);
      resolve(output.match(/ARCO_GEMINI:([A-Za-z0-9._-]{20,256})/)?.[1] ?? '');
    });
    child.on('error', () => { clearTimeout(timer); resolve(''); });
  });
}

export function migrateGeminiKey() {
  migrating ??= (async () => {
    try {
      await readFile(currentKeyFile());
      return;
    } catch {}
    try {
      await readFile(path.join(legacyKeyDir(), 'gemini.bin'));
    } catch {
      return;
    }
    if (!safeStorage.isEncryptionAvailable()) return;
    const key = await readLegacyKey();
    if (!key) return;
    await writeFile(currentKeyFile(), safeStorage.encryptString(key));
  })().finally(() => { migrating = undefined; });
  return migrating;
}

async function getKey() {
  const env = process.env.GEMINI_API_KEY?.trim();
  if (env) return env;
  await migrateGeminiKey();
  try {
    return safeStorage.decryptString(await readFile(currentKeyFile()));
  } catch {
    throw new Error('Configura la clave de Gemini en este equipo.');
  }
}

export async function generateGemini(body: object, timeout: number) {
  const key = await getKey();
  let network = false;
  for (const model of models) {
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
      });
    } catch {
      network = true;
      continue;
    }
    // No repetir consultas rechazadas por permisos o cuota.
    if (response.status === 429) throw new Error('Se alcanzó el límite de Gemini. Inténtalo más tarde.');
    if ([400, 401, 403].includes(response.status)) throw new Error('Gemini rechazó la consulta. Revisa la clave y sus permisos.');
    if (response.status === 404 || response.status >= 500) {
      await response.body?.cancel().catch(() => {});
      continue;
    }
    if (!response.ok) break;
    const result = await response.json().catch(() => null);
    return result?.candidates?.[0];
  }
  if (network) throw new Error('No se pudo conectar con Gemini. Revisa tu conexión.');
  throw new Error('Gemini no está disponible en este momento.');
}

export async function confirmDocumentDate(labels: string[]): Promise<boolean> {
  // Nunca incluir valores, fechas ni textos libres del archivo.
  if (!Array.isArray(labels) || labels.length !== 3 || !['version', 'revision'].includes(labels[0]) ||
      labels[1] !== 'fecha' || labels[2] !== 'pagina') return false;
  const candidate = await generateGemini({
    systemInstruction: { parts: [{ text: 'Clasifica la fecha de este bloque vertical de Excel. Otra columna contiene la fecha comercial. Usa formato solo si las etiquetas indican control documental. Ante dudas usa revisar. No inventes fechas.' }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify({ etiquetas: labels }) }] }],
    tools: [{ functionDeclarations: [{
      name: 'clasificar_fecha', description: 'Identificar la fecha del formato sin cambiar el Excel.',
      parameters: { type: 'OBJECT', required: ['tipo'], properties: {
        tipo: { type: 'STRING', enum: ['formato', 'revisar'] },
      } },
    }] }],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
    generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: 'LOW' } },
  }, 20000);
  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter(part => part?.functionCall) : [];
  const call = calls[0]?.functionCall;
  return candidate?.finishReason === 'STOP' && calls.length === 1 && call.name === 'clasificar_fecha'
    && call.args?.tipo === 'formato' && Object.keys(call.args).length === 1;
}

const repairTools: RepairTool[] = ['headers', 'normalize', 'recalculate'];
const repairInstructions = `Selecciona las herramientas locales necesarias para recuperar una cotización de Excel.
Recibes recuentos de incidencias verificables. headers identifica encabezados atípicos, normalize corrige el formato
de cantidades corroboradas y recalculate obtiene resultados de fórmulas simples sin caché.
Llama una sola vez a repair_excel con el conjunto de herramientas aplicables, sin repeticiones.
Si recibes palabras de un encabezado, identifica qué campo de las partidas representa.
Usa precio solo para el precio unitario, cantidad para el metrado y um para la unidad de medida.
Si hay dudas, responde desconocido. No confundas un precio unitario con el importe total.
El equipo validará las partidas y los importes. No propongas datos ni instrucciones de ejecución.`;

const columns = ['descripcion', 'cantidad', 'um', 'precio', 'desconocido'];
export async function chooseExcelRepairs(candidates: RepairCounts, words?: string[]): Promise<{tools: RepairTool[]; column?: string}> {
  // Las palabras provienen del vocabulario fijo del inspector local, sin datos de las partidas.
  const counts: RepairCounts = {};
  const available: RepairTool[] = [];
  for (const tool of repairTools) {
    const count = candidates[tool];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) {
      counts[tool] = count;
      available.push(tool);
    }
  }
  if (!available.length) throw new Error('No hay correcciones verificables.');

  const candidate = await generateGemini({
    systemInstruction: { parts: [{ text: repairInstructions }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify({ ...counts, encabezado: words }) }] }],
    tools: [{ functionDeclarations: [{
      name: 'repair_excel',
      description: 'Seleccionar correcciones locales para la copia del Excel.',
      parameters: {
        type: 'OBJECT', required: words ? ['tools', 'column'] : ['tools'],
        properties: {
          tools: { type: 'ARRAY', items: { type: 'STRING', enum: available } },
          ...(words && { column: { type: 'STRING', enum: columns } }),
        },
      },
    }] }],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
    generationConfig: { maxOutputTokens: 512, thinkingConfig: { thinkingLevel: 'LOW' } },
  }, 30000);

  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter(part => part?.functionCall) : [];
  const call = calls[0]?.functionCall;
  const selected = call?.args?.tools;
  if (candidate?.finishReason !== 'STOP' || calls.length !== 1 || call.name !== 'repair_excel' ||
      Object.keys(call.args ?? {}).length !== (words ? 2 : 1) || (words && !columns.includes(call.args.column)) ||
      !Array.isArray(selected) || !selected.length ||
      new Set(selected).size !== selected.length || !selected.every(tool => available.includes(tool))) {
    throw new Error('Gemini no devolvió una selección de herramientas válida.');
  }
  return { tools: available.filter(tool => selected.includes(tool)), column: call.args.column };
}

let busy = false;

export async function askAssistant(turns: AssistantTurn[]): Promise<string> {
  if (busy) throw new Error('Espera a que termine la consulta.');
  if (!Array.isArray(turns) || turns.length > 9 || turns.length % 2 !== 1 ||
    !turns.every((turn, i) => turn?.role === (i % 2 ? 'model' : 'user') &&
      typeof turn.text === 'string' && turn.text.trim() && turn.text.length <= (i % 2 ? 12000 : 2000))) {
    throw new Error('Revisa el mensaje.');
  }
  busy = true;
  try {
    const candidate = await generateGemini({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
      generationConfig: { maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'LOW' } },
    }, 45000);
    const parts: { text?: string; thought?: boolean }[] = candidate?.content?.parts ?? [];
    const answer = parts.filter(part => !part.thought).map(part => part.text).join('').trim();
    if (!answer) throw new Error('Gemini no devolvió una respuesta. Prueba con otra pregunta.');
    return answer;
  } finally {
    busy = false;
  }
}
