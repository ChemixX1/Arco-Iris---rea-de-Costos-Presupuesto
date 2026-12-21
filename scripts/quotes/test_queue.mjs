import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../../src/components/quotes/quoteQueue.ts', import.meta.url))],
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { activeEntry, addEntry, emptyDestination, validRate } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('la moneda y la tasa se guardan por archivo', () => {
  const a = addEntry({ name: 'a.xlsx' }, { ...emptyDestination(), currency: 'USD', rate: '3,75' });
  const b = addEntry({ name: 'b.pdf' }, emptyDestination());
  assert.equal(activeEntry([a, b], b.file).destination.currency, 'PEN');
  assert.equal(b.destination.rate, '');
  assert.equal(activeEntry([a, b], a.file).destination.rate, '3,75');
  for (const rate of ['0,10', '3.75', '3,79845', '10']) assert.ok(validRate(rate));
  for (const rate of ['', '0', '3e0', '-1', '10.01', '3,5.1', '3.12345678901']) assert.ok(!validRate(rate));
});

test('cada cotización conserva su código, incluso tras un error o al cambiar el orden', () => {
  const a = addEntry({ name: 'CS-001-40.xlsx' }, emptyDestination());
  const b = addEntry({ name: 'Obra CS-004-120.pdf' }, emptyDestination());
  const c = addEntry({ name: 'Trabajo.xlsx' }, emptyDestination());
  assert.deepEqual([a, b, c].map(x => x.destination.erpCode), ['000040', 'CS-004-000120', '']);
  a.destination.erpCode = '123456';
  a.state = 'error';
  assert.equal(activeEntry([a, b, c], a.file).destination.erpCode, '123456');
  assert.equal(activeEntry([a, b, c], b.file).destination.erpCode, 'CS-004-000120');
  b.state = 'done';
  assert.equal(activeEntry([a, b, c], b.file), c);
  c.state = 'kept';
  assert.equal(activeEntry([a, b, c], c.file), a);
  a.state = 'done';
  assert.equal(activeEntry([a, b, c]), undefined);
});

test('no infiere un destino ambiguo ni comparte datos del cliente entre archivos', () => {
  const draft = { ...emptyDestination('crear'), ruc: '20123456789', requester: 'Ejemplo' };
  const first = addEntry({ name: 'primero.xlsx' }, draft);
  const second = addEntry({ name: 'CS-001-3 y CS-001-5.xlsx' }, emptyDestination(draft.mode));
  assert.equal(first.destination.ruc, draft.ruc);
  assert.equal(second.destination.ruc, '');
  assert.equal(second.destination.requester, '');
  assert.equal(second.destination.erpCode, '');
  const manual = addEntry({ name: 'CS-001-3.pdf' }, { ...emptyDestination(), erpCode: '000007' });
  assert.equal(manual.destination.erpCode, '000007');
});
