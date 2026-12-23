import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Aísla incluso el descubrimiento del conector. Solo hay libros sintéticos y el ERP simulado.
const project = fileURLToPath(new URL('../../', import.meta.url));
const sandbox = mkdtempSync(join(tmpdir(), 'quotes-recovery-'));
after(() => rmSync(sandbox, { recursive: true, force: true }));
const root = 'src/components/Script Cotizaciones';
// El lector con soporte de Excel binario importa libros.py. Las versiones anteriores no lo incluyen.
const adapters = existsSync(join(project, root, 'cotiza/libros.py')) ? ['libros'] : [];
for (const [dir, files] of [
  ['scripts/quotes', ['local_review', 'repair_excel', 'excel_cells']],
  [root + '/cotiza', ['__init__', 'excel', 'agrupadores', 'descripciones', 'control', ...adapters]],
]) {
  mkdirSync(join(sandbox, dir), { recursive: true });
  for (const name of files) copyFileSync(join(project, dir, name + '.py'), join(sandbox, dir, name + '.py'));
}

const url = 'https://test.invalid/';
const { outputFiles } = await build({
  stdin: { contents: "export * from './electron/quotes.ts'; export { handlers } from 'electron';", resolveDir: project },
  platform: 'node', format: 'esm', bundle: true, write: false,
  define: {
    __dirname: JSON.stringify(join(sandbox, 'dist-electron')),
    'process.env.GEMINI_API_KEY': '"test-key"',
    'process.env.VITE_DEV_SERVER_URL': JSON.stringify(url),
  },
  plugins: [{
    name: 'mock-electron',
    setup(builder) {
      builder.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'mock' }));
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `
        export const handlers = new Map();
        export const ipcMain = { handle: (name, fn) => handlers.set(name, fn) };
        export const app = { getPath: () => ${JSON.stringify(homedir())} };
        export const safeStorage = {};
        export const shell = { showItemInFolder: () => {} };
      ` }));
    },
  }],
});
const { registerQuotes, pythonPath, handlers } = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'));
const python = await pythonPath();
const run = (code, ...files) => execFileSync(python, ['-B', '-X', 'utf8', '-c', code, ...files],
  { cwd: sandbox, windowsHide: true });
run(`
import openpyxl
for name, partial in [('prueba', 15), ('descuadre', 99)]:
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.append(['Item', 'Description', 'UM', 'Cantidad', 'Precio', 'Parcial'])
    sheet.append([1, 'Trabajo privado', 'UND', '3und', 25, '=D2*E2'])
    sheet.append([2, 'Otra partida', 'M2', 3, 5, partial])
    book.save(name + '.xlsx')
book = openpyxl.Workbook()
sheet = book.active
sheet.append(['Item', 'Descripción', 'UM', 'Cantidad solicitada', 'Precio', 'Parcial'])
sheet.append([1, 'Trabajo privado', 'M2', 3, 5, 15])
book.save('etiqueta.xlsx')
book = openpyxl.Workbook()
sheet = book.active
sheet.title = 'PPTO'
for n, label, value in [(1,'Código:', 'DOC-FOR-01'), (2,'Versión:', 1),
                         (3,'Fecha:', '15/08/2026'), (4,'Página:', '1 de 1')]:
    sheet.cell(n, 9, label)
    sheet.cell(n, 10, value)
sheet['A6'], sheet['B6'] = 'Cliente:', 'Ejemplo'
sheet['A7'], sheet['B7'] = 'Fecha:', '17/09/2026'
sheet.append(['Item', 'Descripción','Und.', 'Metrado', 'Precio unitario', 'Precio parcial'])
sheet.append([1, 'Ejemplo', 'M2', 2, 50, 100])
sheet.append(['Costo directo', 100])
sheet.append(['Gastos generales', '10%', 10])
sheet.append(['Utilidad', '10%', 10])
sheet.append(['Subtotal', 120])
sheet.append(['Los montos no incluyen IGV'])
book.save('presupuesto.xlsx')
sheet['I1'], sheet['I2'] = 'Documento:', 'Revisión:'
book.save('documento.xlsx')
sheet['I1'] = None
sheet['A7'] = 'Fecha de cotización:'
book.save('parcial.xlsx')
sheet['I1'], sheet['I2'], sheet['A7'] = 'Código:', 'Versión:', 'Fecha:'
sheet['A5'], sheet['B5'] = 'Fecha de cotización:', '03/10/2026'
book.save('conflicto.xlsx')
`);
const changes = { headers: 1, normalize: 1, recalculate: 1 };
function fixture(t, { offline = false, name = 'prueba', args = { tools: Object.keys(changes) } } = {}) {
  const dir = mkdtempSync(join(sandbox, 'caso-'));
  const source = join(dir, name + '.xlsx');
  copyFileSync(join(sandbox, name + '.xlsx'), source);
  const stages = [];
  const frame = { url, send: (channel, stage) => { if (channel === 'quotes:stage') stages.push(stage); } };
  registerQuotes(() => ({ webContents: { mainFrame: frame } }));
  const invoke = (method, ...args) => handlers.get('quotes:' + method)({ senderFrame: frame }, ...args);
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    if (offline) throw new Error('sin red');
    const functionCall = { name: name === 'parcial' ? 'clasificar_fecha' : 'repair_excel', args };
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall }] } }] });
  });
  return { source, dir, stages, fetch, reveal: name => invoke('reveal-repair', name),
    history: () => invoke('history', 'recent'), detail: code => invoke('detail', code),
    prepare: () => invoke('prepare', source, { mode: 'crear' }),
    send: token => invoke('send', token, 'file') };
}

for (const offline of [false, true]) {
  test('valida la copia sin habilitar el envío al faltar el ERP ' + (offline ? 'sin conexión' : 'con Gemini'), async t => {
    const { source, dir, stages, fetch, prepare, send, reveal } = fixture(t, { offline });
    const original = readFileSync(source);
    const preview = await prepare();
    assert.equal(preview.local.count, 2);
    assert.equal('token' in preview, false);
    await assert.rejects(send('fake-token'), /Actualiza/);
    assert.equal(preview.repair.withAI, !offline);
    assert.equal(preview.repair.count, 2);
    await reveal(preview.repair.name);
    await assert.rejects(reveal('otro.xlsx'), /localizar/);
    assert.deepEqual(preview.repair.changes, changes);
    assert.ok(stages.includes('repair') && stages.includes('validate') && !stages.includes('send'));
    assert.deepEqual(readFileSync(source), original);
    assert.equal(fetch.mock.callCount(), offline ? 2 : 1);
    const body = JSON.parse(fetch.mock.calls[0].arguments[1].body);
    assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), changes);
    run(`
import openpyxl, sys
sheet = openpyxl.load_workbook(sys.argv[1], data_only=True).active
assert sheet['B1'].value == 'Descripción' and sheet['D2'].value == 3 and sheet['F2'].value == 75
assert openpyxl.load_workbook(sys.argv[1]).active['F2'].value == '=D2*E2'
`, join(dir, preview.repair.name));
  });
}

test('si Gemini devuelve solo parte del plan, las operaciones verificables se completan localmente', async t => {
  const { prepare, source } = fixture(t, { args: { tools: ['headers'] } });
  const original = readFileSync(source);
  const { repair, local } = await prepare();
  assert.equal(repair.withAI, false);
  assert.deepEqual(repair.changes, changes);
  assert.equal(local.count, 2);
  assert.deepEqual(readFileSync(source), original);
});

test('PPTO distingue la fecha del formato de la cotización y valida el subtotal con recargos', async t => {
  const { source, prepare, send, fetch } = fixture(t, { name: 'presupuesto' });
  const original = readFileSync(source);
  assert.deepEqual(await prepare(), {local:{count:1, date:'17/09/2026', total:'120.00'}});
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(readFileSync(source), original);
  await assert.rejects(send('fake-token'), /Actualiza/);
});

test('Documento y Revisión identifican el formato sin consultar a Gemini', async t => {
  const { prepare, fetch } = fixture(t, { name: 'documento' });
  assert.equal((await prepare()).local.date, '17/09/2026');
  assert.equal(fetch.mock.callCount(), 0);
});

test('Gemini confirma un membrete incompleto sin recibir celdas, cifras ni nombres', async t => {
  const { prepare, fetch, source } = fixture(t, { name: 'parcial', args: { tipo: 'formato' } });
  const original = readFileSync(source);
  assert.deepEqual(await prepare(), {local:{count:1, date:'17/09/2026', total:'120.00'}});
  assert.equal(fetch.mock.callCount(), 1);
  const body = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { etiquetas: ['revision', 'fecha', 'pagina'] });
  assert.doesNotMatch(JSON.stringify(body), /2026|Ejemplo|parcial.xlsx|PPTO/i);
  assert.deepEqual(readFileSync(source), original);
});

test('no se aceptan fechas proporcionadas por Gemini', async t => {
  const { prepare } = fixture(t, { name: 'parcial', args: { tipo: 'formato', fecha: '11/02/2026' } });
  await assert.rejects(prepare(), /distinguir la fecha/);
});

test('dos fechas comerciales diferentes siguen bloqueando la preparación', async t => {
  const { prepare } = fixture(t, { name: 'conflicto' });
  await assert.rejects(prepare(), /dos valores distintos para fecha/);
});

test('un parcial incorrecto impide guardar la copia y autorizar el envío', async t => {
  const { dir, prepare, send } = fixture(t, { name: 'descuadre' });
  await assert.rejects(prepare(), /subtotal no coincide|diferencias entre los importes/i);
  assert.deepEqual(readdirSync(dir), ['descuadre.xlsx']);
  await assert.rejects(send('fake-token'), /Actualiza/);
});

test('para una etiqueta nueva, Gemini confirma la columna y solo recibe palabras filtradas', async t => {
  const { dir, prepare, fetch } = fixture(t, {
    name: 'etiqueta', args: { tools: ['headers'], column: 'cantidad' },
  });
  const { repair } = await prepare();
  assert.equal(repair.withAI, true);
  assert.deepEqual(repair.changes, { headers: 1 });
  const body = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), {
    headers: 1, encabezado: ['cantidad', 'solicitada'],
  });
  run(`
import openpyxl, sys
sheet = openpyxl.load_workbook(sys.argv[1]).active
assert sheet['D1'].value.lower() == 'cantidad' and sheet['D2'].value == 3
`, join(dir, repair.name));
});

for (const offline of [false, true]) {
  test('descarta una etiqueta nueva ' + (offline ? 'sin conexión' : 'si Gemini propone otra columna'), async t => {
    const { dir, prepare, fetch, send } = fixture(t, {
      name: 'etiqueta', offline, args: { tools: ['headers'], column: 'precio' },
    });
    await assert.rejects(prepare(), /no se encontró una tabla/i);
    assert.equal(fetch.mock.callCount(), offline ? 2 : 1);
    assert.deepEqual(readdirSync(dir), ['etiqueta.xlsx']);
    await assert.rejects(send('fake-token'), /Actualiza/);
  });
}

test('un error de conexión al ERP no dispara reparaciones ni reintentos de envío', async t => {
  const connector = join(sandbox, root, 'envio_directo.py');
  t.after(() => rmSync(connector));
  writeFileSync(connector, `
import json, sys
assert json.load(sys.stdin)["action"] == "preview"
print("QT_STAGE:erp", file=sys.stderr, flush=True)
print(json.dumps({"error": "Sin acceso al ERP"}))
`);
  const { prepare, send, fetch, stages, dir } = fixture(t);
  await assert.rejects(prepare(), /Sin acceso al ERP/);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(stages.at(-1), 'erp');
  assert.deepEqual(readdirSync(dir), ['prueba.xlsx']);
  await assert.rejects(send('fake-token'), /Actualiza/);
});

test('solo el plan confirmado permite enviar la copia y exige ambos archivos intactos', async t => {
  const connector = join(sandbox, root, 'envio_directo.py');
  t.after(() => rmSync(connector));
  writeFileSync(connector, `
import json, sys
from pathlib import Path
req = json.load(sys.stdin)
name = Path(req["source"]).name
if name == "prueba.xlsx":
    assert req["action"] == "preview"
    result = {"error": "Faltan los encabezados"}
elif req["action"] == "preview":
    result = {"data": {"token": "fake-token", "previous": 0, "count": 2}}
else:
    assert req["action"] == "send" and req["options"]["token"] == "fake-token"
    result = {"data": {"verified": True, "name": name}}
print(json.dumps(result))
`);
  for (const target of ['original', 'copy', 'unchanged']) {
    const { source, dir, prepare, send } = fixture(t);
    const { token, repair } = await prepare();
    assert.equal(token, 'fake-token');
    if (target === 'unchanged') {
      await assert.rejects(send('wrong-token'), /Actualiza/);
      assert.deepEqual(await send(token), { verified: true, name: repair.name });
    } else {
      appendFileSync(target === 'original' ? source : join(dir, repair.name), 'cambio');
      await assert.rejects(send(token), /archivo cambió/);
    }
    await assert.rejects(send(token), /Actualiza/);
  }
});

test('detalle del historial exige un código reciente único del mismo cliente y emisor', async t => {
  const connector = join(sandbox, root, 'envio_directo.py');
  t.after(() => rmSync(connector));
  writeFileSync(connector, `
import json, sys
req = json.load(sys.stdin)
assert req["action"] == "history"
def record(code):
    return dict(code=code, client="Empresa", clientKey="demo", date="01/02/2026", subject="Obra", state="EMITIDO")
if req["scope"] == "recent":
    rows = [record(x) for x in ["A", "B", "C", "C", "D"]]
else:
    assert req["scope"] == "dashboard" and req["includeLines"]
    row = record(req["code"])
    row["payment"] = "Contado"
    row["partidas"] = [dict(descripcion="Transporte", um="GLB", cantidad=1, precio=300)]
    if req["code"] == "B":
        row["clientKey"] = "otro"
    rows = [row, row] if req["code"] == "D" else [row]
print(json.dumps({"data":rows}))
`);
  const {history, detail} = fixture(t);
  assert.equal(await detail('A'), null);
  await history();
  await assert.rejects(handlers.get('quotes:detail')({senderFrame:{url}}, 'A'), /no autorizado/);
  for (const code of ['B', 'C', 'D', 'E']) assert.equal(await detail(code), null);
  const report = await detail('A');
  assert.equal(report.payment, 'Contado');
  assert.deepEqual(report.lines, [{descripcion:'Transporte', um:'GLB', cantidad:'1', precio:'300', codigo:'', agrupador:''}]);
});

test('sin líneas del ERP, solo el envío completo verificado con el mismo total permite respaldar el detalle', async t => {
  const connector = join(sandbox, root, 'envio_directo.py');
  t.after(() => rmSync(connector));
  for (const [verified, total, previous, expectLine] of [[true, 120, 0, true], [false, 120, 0, false],
    [true, 121, 0, false], [true, 120, 1, false]]) {
    writeFileSync(connector, `
import json, sys
req = json.load(sys.stdin)
row = dict(code="A", client="Empresa", clientKey="demo", date="01/02/2026", subject="Obra", state="EMITIDO")
if req["action"] == "history":
    data = [row]
elif req["action"] == "preview":
    data = dict(row, token="prueba", count=${previous + 1}, previous=${previous}, kept=0, updated=0)
else:
    data = dict(row, verified=${verified ? 'True' : 'False'}, count=${previous + 1}, total="${total}")
print(json.dumps({"data":data}))
`);
    const {prepare, send, history, detail} = fixture(t, { name:'presupuesto' });
    const {token} = await prepare();
    assert.equal((await send(token)).verified, verified);
    await history();
    const report = await detail('A');
    assert.equal(report.lines?.[0]?.descripcion, expectLine ? 'Ejemplo' : undefined);
  }
});
