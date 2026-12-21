import { read, utils, type CellObject, type WorkBook, type WorkSheet } from 'xlsx';

type PreviewCell = {
  text: string;
  colSpan?: number;
  rowSpan?: number;
  fill?: string;
  numeric?: boolean;
};

export type SheetPage = { index: number; page: number };
export type ExcelPreviewData = SheetPage & {
  names: string[];
  pages: number;
  widths: number[];
  rows: { height?: number; cells: PreviewCell[] }[];
};

let workbook: WorkBook;
let names: string[];
const cellsPerPage = 4096;

function displayCell(cell?: CellObject): PreviewCell {
  if (!cell) return { text: '' };
  const text = cell.f && (cell.v == null || cell.t === 'z') ? '=' + cell.f : cell.w ?? utils.format_cell(cell);
  const result: PreviewCell = { text };
  if (cell.t === 'n') result.numeric = true;
  const rgb = cell.s?.fgColor?.rgb;
  if (typeof rgb === 'string' && /^(?:[\da-f]{2})?[\da-f]{6}$/i.test(rgb)) {
    result.fill = '#' + rgb.slice(-6);
  }
  return result;
}

function preview(sheet: WorkSheet, { index, page }: SheetPage): ExcelPreviewData | null {
  const range = utils.decode_range(sheet['!ref'] ?? 'A1');
  const merges = sheet['!merges'] ?? [];
  const cols = sheet['!cols'] ?? [];
  const rows = sheet['!rows'] ?? [];
  // La última combinación puede extenderse más allá de las celdas con valor.
  for (const { s, e } of merges) {
    range.s.r = Math.min(range.s.r, s.r);
    range.s.c = Math.min(range.s.c, s.c);
    range.e.r = Math.max(range.e.r, e.r);
    range.e.c = Math.max(range.e.c, e.c);
  }
  const { s, e } = range;
  // Evita montar toda la hoja en el DOM a la vez, sin descartar filas.
  const rowCount = Math.max(1, Math.min(180, Math.floor(cellsPerPage / (e.c - s.c + 1))));
  const pages = Math.ceil((e.r - s.r + 1) / rowCount);
  if (page < 0 || page >= pages) return null;
  const first = s.r + page * rowCount;
  const last = Math.min(e.r, first + rowCount - 1);

  const spans = new Map<string, PreviewCell>();
  const covered = new Set<string>();
  let mergedCells = 0;
  for (const { s, e } of merges) {
    if (e.r < first || s.r > last || rows[s.r]?.hidden || cols[s.c]?.hidden) continue;
    const start = Math.max(first, s.r);
    const end = Math.min(last, e.r);
    mergedCells += (end - start + 1) * (e.c - s.c + 1);
    if (mergedCells > rowCount * (e.c - s.c + 1)) return null;
    let rowSpan = 0, colSpan = 0;
    let anchor = '';
    for (let r = start; r <= end; r++) {
      if (rows[r]?.hidden) continue;
      rowSpan++;
      for (let c = s.c; c <= e.c; c++) {
        if (cols[c]?.hidden) continue;
        if (rowSpan === 1) colSpan++;
        const address = utils.encode_cell({ r, c });
        if (!anchor) anchor = address;
        else covered.add(address);
      }
    }
    if (anchor) spans.set(anchor, { ...displayCell(sheet[utils.encode_cell(s)]), rowSpan, colSpan });
  }

  const result: ExcelPreviewData = { names, index, page, pages, widths: [], rows: [] };
  for (let c = s.c; c <= e.c; c++) {
    if (!cols[c]?.hidden) result.widths.push(cols[c]?.wpx || 100);
  }
  for (let r = first; r <= last; r++) {
    if (rows[r]?.hidden) continue;
    const cells: PreviewCell[] = [];
    for (let c = s.c; c <= e.c; c++) {
      if (cols[c]?.hidden) continue;
      const address = utils.encode_cell({ r, c });
      if (!covered.has(address)) cells.push(spans.get(address) ?? displayCell(sheet[address]));
    }
    result.rows.push({ height: rows[r]?.hpx, cells });
  }
  return result;
}

self.onmessage = async ({ data }: MessageEvent<File | SheetPage>) => {
  try {
    if (data instanceof File) {
      workbook = read(await data.arrayBuffer(), {
        type: 'array', cellStyles: true, cellHTML: false, nodim: true,
      });
      if (!workbook.Workbook && !workbook.bookType) throw new Error();
      names = workbook.SheetNames.filter((_, i) => !workbook.Workbook?.Sheets?.[i]?.Hidden);
    }
    const request = data instanceof File ? { index: 0, page: 0 } : data;
    const sheet = workbook.Sheets[names[request.index]];
    self.postMessage(sheet ? preview(sheet, request) : null);
  } catch {
    self.postMessage(null);
  }
};
