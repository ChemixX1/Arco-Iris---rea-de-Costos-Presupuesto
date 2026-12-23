import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../../electron/formatArchive.ts', import.meta.url))],
  platform: 'node', format: 'esm', bundle: true, write: false,
});
const { archiveQuote } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const code = 'CS-001-006018';
const customer = { cliente: 'KALLPA GENERACION S.A.', ruc: '20538810682' };

async function fixture(t) {
  const temp = await mkdtemp(path.join(tmpdir(), 'arco-archive-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, '1 PROFORMAS');
  await mkdir(root);
  await writeFile(path.join(temp, 'documento.pdf'), 'pdf');
  await writeFile(path.join(temp, 'documento.docx'), 'word');
  const original = path.join(temp, 'Presupuesto de instalación.xlsm');
  const erpPdf = path.join(temp, 'CS-001-006018.pdf');
  await writeFile(original, Buffer.from([0, 1, 255, 3, 20]));
  await writeFile(erpPdf, 'erp-pdf');
  return { temp, root, original, erpPdf };
}

test('reutiliza la empresa por RUC y conserva el Excel de comparación byte por byte', async t => {
  const { root, temp, original, erpPdf } = await fixture(t);
  await mkdir(path.join(root, 'Kallpa'));
  const { folder, name, excel } = await archiveQuote(root, code, customer, temp, original, erpPdf);
  assert.equal(folder, path.join(root, 'Kallpa', 'CS-001-006018'));
  assert.equal(name, 'COT ' + code);
  assert.equal(excel, path.basename(original));
  assert.deepEqual(await readFile(path.join(folder, excel)), await readFile(original));
  assert.equal(await readFile(path.join(folder, name + '.pdf'), 'utf8'), 'pdf');
  assert.equal(await readFile(path.join(folder, name + '.docx'), 'utf8'), 'word');
  assert.equal(await readFile(path.join(folder, path.basename(erpPdf)), 'utf8'), 'erp-pdf');
});

test('usa la empresa elegida y no crea otra carpeta con el mismo nombre', async t => {
  const { root, temp, original, erpPdf } = await fixture(t);
  await mkdir(path.join(root, 'KALLPA GENERACION S.A.'));
  const result = await archiveQuote(root, code, {
    cliente: 'KALLPA GENERACION S.A.', ruc: '20538810682', label: 'Kallpa', name: 'KALLPA GENERACION S.A.',
  }, temp, original, erpPdf);
  assert.equal(result.folder, path.join(root, 'KALLPA GENERACION S.A.', 'CS-001-006018'));
  assert.deepEqual(await readdir(root), ['KALLPA GENERACION S.A.']);
});

test('reutiliza la carpeta legal cuando el contenedor muestra el nombre corto', async t => {
  const { root, temp, original, erpPdf } = await fixture(t);
  const legal = 'LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A.';
  await mkdir(path.join(root, legal));
  const result = await archiveQuote(root, code, {
    cliente: legal, ruc: '20100190797', label: 'Gloria', name: legal,
  }, temp, original, erpPdf);
  assert.equal(result.folder, path.join(root, legal, 'CS-001-006018'));
  assert.deepEqual(await readdir(root), [legal]);
});

test('al repetir el CS crea versiones sin reemplazar archivos previos', async t => {
  const { root, temp, original, erpPdf } = await fixture(t);
  const first = await archiveQuote(root, code, customer, temp, original, erpPdf);
  const previous = await readFile(original);
  await writeFile(original, 'otro libro');
  await writeFile(path.join(temp, 'documento.pdf'), 'pdf nuevo');
  const second = await archiveQuote(root, code, customer, temp, original, erpPdf);
  assert.equal(first.folder, second.folder);
  assert.equal(second.name, first.name + ' (2)');
  assert.equal((await readdir(first.folder)).length, 8);
  assert.equal(await readFile(path.join(first.folder, first.name + '.pdf'), 'utf8'), 'pdf');
  assert.deepEqual(await readFile(path.join(first.folder, first.excel)), previous);
  assert.equal(await readFile(path.join(second.folder, second.excel), 'utf8'), 'otro libro');
});

test('acepta PDF sin Excel y reconoce una carpeta ya creada sin el sufijo legal', async t => {
  const { root, temp, erpPdf } = await fixture(t);
  await mkdir(path.join(root, 'PRUEBA'));
  const result = await archiveQuote(root, code, { cliente: 'Prueba S.A.C.', ruc: '' }, temp, undefined, erpPdf);
  assert.equal(result.folder, path.join(root, 'PRUEBA', 'CS-001-006018'));
  assert.equal(result.excel, undefined);
  assert.equal((await readdir(result.folder)).length, 3);
});

test('si el Excel ya está en la carpeta de destino se conserva sin duplicar', async t => {
  const { root, temp, original, erpPdf } = await fixture(t);
  const first = await archiveQuote(root, code, customer, temp, original, erpPdf);
  const existing = path.join(first.folder, first.excel);
  const result = await archiveQuote(root, code, customer, temp, existing, erpPdf);
  assert.equal(result.excel, first.excel);
  assert.equal((await readdir(first.folder)).length, 7);
  assert.deepEqual(await readFile(existing), await readFile(original));
});

test('un fallo al copiar el Excel revierte solamente los archivos de esta generación', async t => {
  const { root, temp, erpPdf } = await fixture(t);
  const previous = await archiveQuote(root, code, customer, temp, undefined, erpPdf);
  const before = await readdir(previous.folder);
  await assert.rejects(archiveQuote(root, code, customer, temp, path.join(temp, 'ausente.xlsx'), erpPdf));
  assert.deepEqual(await readdir(previous.folder), before);
});

test('rechaza códigos y nombres de carpeta no válidos antes de escribir', async t => {
  const { root, temp } = await fixture(t);
  for (const value of ['../6018', 'CS-001-000000', 'CS-001-001/..', '6018']) {
    await assert.rejects(archiveQuote(root, value, customer, temp), /código CS/);
  }
  await assert.rejects(archiveQuote(root, code, { cliente: '..', ruc: '' }, temp), /empresa/);
  assert.deepEqual(await readdir(root), []);
});
