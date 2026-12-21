import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react';
import { isExcel } from '../../quotes';
import type { ExcelPreviewData, SheetPage } from './excelPreview.worker';
import { useQuoteError } from './QuoteNotices';
import './quoteFilePreview.css';

function cellColors(fill?: string) {
  if (!fill || fill.toLowerCase() === '#ffffff') return;
  const rgb = parseInt(fill.slice(1), 16);
  const brightness = (rgb >> 16) * .299 + ((rgb >> 8) & 255) * .587 + (rgb & 255) * .114;
  return { backgroundColor: fill, color: brightness < 140 ? 'white' : '#151619' };
}

const Worksheet = memo(function Worksheet({ sheet, select }: { sheet: ExcelPreviewData; select: (request: SheetPage) => void }) {
  const { index, page, pages } = sheet;
  const totalWidth = sheet.widths.reduce((a, b) => a + b, 0);
  return (
    <>
      <div key={`${index}-${page}`} className="qt-sheet-scroll" tabIndex={0}>
        <table aria-label={sheet.names[index]}>
          <colgroup>
            {sheet.widths.map((width, i) => <col key={i} style={{ width: `${width * 100 / totalWidth}%` }} />)}
          </colgroup>
          <tbody>
            {sheet.rows.map(({ cells, height }, r) => (
              <tr key={r} style={{ height }}>
                {cells.map((cell, c) => (
                  <td key={c} colSpan={cell.colSpan} rowSpan={cell.rowSpan}
                    style={cellColors(cell.fill)} className={cell.numeric ? 'qt-number' : undefined}>
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(sheet.names.length > 1 || pages > 1) && (
        <div className="qt-sheet-tabs">
          {pages > 1 && <>
            <button type="button" aria-label="Página anterior" disabled={!page}
              onClick={() => select({ index, page: page - 1 })}><ChevronLeft size={18} /></button>
            <button type="button" aria-label="Página siguiente" disabled={page + 1 >= pages}
              onClick={() => select({ index, page: page + 1 })}><ChevronRight size={18} /></button>
          </>}
          {sheet.names.length > 1 && sheet.names.map((name, i) => (
            <button key={name} type="button" aria-pressed={i === index}
              onClick={() => select({ index: i, page: 0 })}>{name}</button>
          ))}
        </div>
      )}
    </>
  );
});

export function QuoteFilePreview({ file, open, close }: { file: File; open: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const worker = useRef<Worker | null>(null);
  const select = useCallback((request: SheetPage) => worker.current?.postMessage(request), []);
  const [sheet, setSheet] = useState<ExcelPreviewData | null>(null);
  const [pdf, setPdf] = useState('');
  const [failed, setFailed] = useState(false);
  const notify = useQuoteError();

  useLayoutEffect(() => {
    const element = dialog.current!;
    if (open && !failed) element.showModal();
    else element.close();
  }, [open, failed]);

  useEffect(() => {
    if (open && failed) {
      close();
      notify('No se pudo previsualizar el archivo.');
    }
  }, [open, failed, close, notify]);

  useEffect(() => {
    let url: string | undefined;
    setFailed(false);
    setSheet(null);
    if (isExcel(file.name)) {
      const reader = new Worker(new URL('./excelPreview.worker.ts', import.meta.url), { type: 'module' });
      worker.current = reader;
      reader.onmessage = ({ data }: MessageEvent<ExcelPreviewData | null>) => {
        setSheet(data);
        setFailed(!data);
      };
      reader.onerror = () => setFailed(true);
      reader.postMessage(file);
    } else {
      // El visor nativo del PDF usa la barra del sistema en su propio contexto.
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;visibility:hidden;overflow:scroll;width:100px;height:100px';
      document.body.append(probe);
      dialog.current?.style.setProperty('--pdf-gutter', `${probe.offsetWidth - probe.clientWidth}px`);
      probe.remove();
      // El visor de Chromium debe recibir siempre un PDF, incluso si el sistema omitió el MIME.
      url = URL.createObjectURL(file.slice(0, file.size, 'application/pdf'));
      setPdf(url);
    }
    return () => {
      worker.current?.terminate();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <dialog className="qt-preview app-no-drag" ref={dialog} aria-label={file.name}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="qt-preview-header">
        <span title={file.name} dir="auto">{file.name}</span>
        <button className="qt-preview-close" type="button" aria-label="Cerrar" onClick={close}>
          <X size={23} strokeWidth={2.5} />
        </button>
      </div>
      <div className="qt-preview-content">
        {pdf ? <iframe title={file.name} src={`${pdf}#toolbar=0&navpanes=0&view=FitH`} />
          : sheet ? <Worksheet sheet={sheet} select={select} />
          : <LoaderCircle size={30} className="qt-spin" aria-label="Cargando" />}
      </div>
    </dialog>
  );
}
