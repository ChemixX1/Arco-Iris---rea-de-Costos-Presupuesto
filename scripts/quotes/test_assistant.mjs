import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../../electron/quoteAssistant.ts', import.meta.url))],
  platform: 'node', format: 'esm', bundle: true, write: false,
  define: { 'process.env.GEMINI_API_KEY': '"test-key"' },
  plugins: [{
    name: 'mock-electron',
    setup(builder) {
      builder.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'mock' }));
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export const app = {}, safeStorage = {};' }));
    },
  }],
});
const { chooseExcelRepairs, askAssistant } = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'));

const call = tools => ({ functionCall: { name: 'repair_excel', args: { tools } } });
const reply = (parts, finishReason = 'STOP') => Response.json({ candidates: [{ finishReason, content: { parts } }] });

test('solo comparte recuentos positivos de tipos conocidos y limita las opciones de Gemini', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    reply([{ thought: true, text: '...' }, call(['recalculate', 'headers'])]));
  const selected = await chooseExcelRepairs({
    headers: 2, normalize: 0, recalculate: 3, other: 15, customer: 'Privado', source: 'privado.xlsx',
  });
  assert.deepEqual(selected.tools, ['headers', 'recalculate']);
  assert.equal(fetch.mock.callCount(), 1);
  const [, request] = fetch.mock.calls[0].arguments;
  const body = JSON.parse(request.body);
  assert.doesNotMatch(request.body, /privado|customer|source|other|test-key/i);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { headers: 2, recalculate: 3 });
  const [declaration] = body.tools[0].functionDeclarations;
  assert.equal(declaration.name, 'repair_excel');
  assert.deepEqual(declaration.parameters.properties.tools.items.enum, ['headers', 'recalculate']);
  assert.equal(body.toolConfig.functionCallingConfig.mode, 'ANY');
});

test('sin candidatos verificables no hace peticiones', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => reply([]));
  await assert.rejects(chooseExcelRepairs({ headers: -1, normalize: '123', recalculate: 1.5 }), /verificables/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('acepta subconjuntos y rechaza texto, operaciones indebidas o propuestas truncadas', async t => {
  let response = reply([call(['normalize'])]);
  t.mock.method(globalThis, 'fetch', async () => response);
  const choose = () => chooseExcelRepairs({ headers: 1, normalize: 1 });
  assert.deepEqual((await choose()).tools, ['normalize']);
  for (response of [
    reply([{ text: 'headers' }]), reply([call([])]), reply([call('headers')]),
    reply([call(['headers', 'recalculate'])]), reply([call(['headers', 'headers'])]),
    reply([call(['headers']), call(['normalize'])]), reply([call(['headers'])], 'MAX_TOKENS'),
    reply([{ functionCall: { name: 'other', args: { tools: ['headers'] } } }]),
    reply([{ functionCall: { name: 'repair_excel', args: { tools: ['headers'], code: 'unexpected' } } }]),
    new Response('malformed'),
  ]) await assert.rejects(choose(), /selección de herramientas/);
});

test('propaga fallos de red y de cuota para activar la recuperación local', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }));
  await assert.rejects(chooseExcelRepairs({ headers: 1 }), /límite/);
  fetch.mock.mockImplementation(async () => { throw new Error('timeout'); });
  await assert.rejects(chooseExcelRepairs({ headers: 1 }), /conectar/);
});

test('el chat sigue siendo de texto y no recibe herramientas', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    reply([{ thought: true, text: 'interno' }, { text: 'Respuesta' }]));
  assert.equal(await askAssistant([{ role: 'user', text: 'Pregunta' }]), 'Respuesta');
  assert.equal(JSON.parse(fetch.mock.calls[0].arguments[1].body).tools, undefined);
});
