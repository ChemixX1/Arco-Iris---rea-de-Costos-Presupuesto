import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { findFormatPartner } from '../src/data/formatPartners';
import { normalize } from '../src/data/partners';
import type { ExportResult, Fields } from '../src/formats';

type Customer = Pick<Fields, 'cliente' | 'ruc'> & {
  label?: string;
  name?: string;
};

const LEGAL_SUFFIX = /(SACA|SAA|SAC|SRL|EIRL|SA|SCRL)$/;

function companyName(value: string) {
  const name = value.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ').replace(/\s+/g, ' ')
    .trim().slice(0, 110).replace(/[ .]+$/g, '');
  if (!normalize(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
    throw new Error('No se identificó la empresa. Selecciónala antes de generar la cotización.');
  return name.toUpperCase();
}

function stem(value: string) {
  return normalize(value).replace(LEGAL_SUFFIX, '');
}

function uniqueMatch(entries: string[], predicate: (name: string) => boolean, label: string) {
  const matches = entries.filter(predicate);
  if (matches.length > 1) throw new Error('Hay varias carpetas para ' + label + ' en 1 PROFORMAS.');
  return matches[0];
}

async function companyFolder(root: string, fields: Customer) {
  const partner = findFormatPartner(fields.name || fields.cliente, fields.ruc)
    ?? findFormatPartner(fields.label || '', fields.ruc);
  const preferred = companyName(fields.label || partner?.label || fields.cliente);
  const entries = (await readdir(root, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name);
  const names = [fields.label, partner?.label, fields.name, partner?.name, fields.cliente, preferred]
    .filter((value): value is string => !!value?.trim());

  for (const value of names) {
    const key = normalize(value);
    const found = uniqueMatch(entries, name => normalize(name) === key, value);
    if (found) return found;
  }

  for (const value of names) {
    const key = stem(value);
    if (key.length < 4) continue;
    const found = uniqueMatch(entries, name => stem(name) === key, value);
    if (found) return found;
  }

  for (const value of [fields.label, partner?.label, fields.name, partner?.name]) {
    const key = normalize(value || '');
    if (key.length < 5) continue;
    const found = uniqueMatch(entries, name => {
      const folder = normalize(name);
      return folder === key || folder.includes(key) || stem(name).includes(stem(value || ''));
    }, value!);
    if (found) return found;
  }

  return preferred;
}

async function ensureFolder(folder: string) {
  try {
    await mkdir(folder);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    if (!(await lstat(folder)).isDirectory()) throw new Error('Carpeta de destino no válida: ' + folder);
    return false;
  }
}

function quoteFolderName(code: string) {
  const match = /^CS-\d+-0*([1-9]\d*)$/i.exec(code.trim());
  if (!match) throw new Error('No se pudo identificar el código CS del ERP.');
  return code.trim().toUpperCase();
}

export async function archiveQuote(root: string, code: string, fields: Customer, temp: string,
  original?: string, erpPdf?: string): Promise<ExportResult> {
  const folderName = quoteFolderName(code);
  const company = path.join(root, await companyFolder(root, fields));
  const folder = path.join(company, folderName);
  const created: string[] = [];
  const written: string[] = [];
  try {
    for (const dir of [company, folder]) {
      if (await ensureFolder(dir)) created.push(dir);
    }
    const names = new Set((await readdir(folder)).map(name => name.toLowerCase()));
    const book = original ? path.parse(original) : undefined;
    const erp = erpPdf ? path.parse(erpPdf) : undefined;
    const sameExcel = book && path.relative(folder, book.dir) === '';
    const samePdf = erp && path.relative(folder, erp.dir) === '';
    for (let version = 1; version <= 999; version++) {
      const suffix = version === 1 ? '' : ' (' + version + ')';
      const name = 'COT ' + code.toUpperCase() + suffix;
      const excel = book && !sameExcel && names.has(book.base.toLowerCase())
        ? book.name + suffix + book.ext : book?.base;
      const sourcePdf = erp && !samePdf && names.has(erp.base.toLowerCase())
        ? erp.name + suffix + erp.ext : erp?.base;
      const files = [
        { src: path.join(temp, 'documento.docx'), dest: name + '.docx' },
        { src: path.join(temp, 'documento.pdf'), dest: name + '.pdf' },
      ];
      if (original && excel && !sameExcel) files.push({ src: original, dest: excel });
      if (erpPdf && sourcePdf && !samePdf) files.push({ src: erpPdf, dest: sourcePdf });
      if (files.some(file => names.has(file.dest.toLowerCase()))) continue;
      for (const file of files) {
        const dest = path.join(folder, file.dest);
        await copyFile(file.src, dest, constants.COPYFILE_EXCL);
        written.push(dest);
      }
      return { folder, name, excel };
    }
    throw new Error('Se alcanzó el límite de versiones para esta cotización.');
  } catch (error) {
    for (const file of written) await unlink(file).catch(() => {});
    for (const dir of created.reverse()) await rmdir(dir).catch(() => {});
    throw error;
  }
}
