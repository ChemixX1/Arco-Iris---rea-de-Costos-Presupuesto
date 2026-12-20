import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { isExcel } from '../../quotes';
import type { ExcelPreviewData } from './excelPreview.worker';
import './quoteFilePreview.css';

function cellColors(fill?: string) {
  if (!fill) return;
  const rgb = parseInt(fill.slice(1), 16);
  const brightness = (rgb >> 16) * .299 + ((rgb >> 8) & 255) * .587 + (rgb & 255) * .114;
  return { backgroundColor: fill, color: brightness < 140 ? 'white' : '#151619' };
}

function Worksheet({ sheet, select }: { sheet: ExcelPreviewData; select: (index: number) => void }) {
  return (
    <>
      <div key={sheet.index} className="qt-sheet-scroll light-scroll" tabIndex={0}>
        <table aria-label={sheet.names[sheet.index]}>
          <colgroup>
            {sheet.widths.map((width, i) => <col key={i} style={{ width }} />)}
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
      {sheet.names.length > 1 && (
        <div className="qt-sheet-tabs light-scroll">
          {sheet.names.map((name, i) => (
            <button key={name} type="button" aria-pressed={i === sheet.index}
              onClick={() => select(i)}>{name}</button>
          ))}
        </div>
      )}
    </>
  );
}

export function QuoteFilePreview({ file, close }: { file: File; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const worker = useRef<Worker | null>(null);
  const [sheet, setSheet] = useState<ExcelPreviewData | null>(null);
  const [pdf, setPdf] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    let url: string | undefined;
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
      // El visor de Chromium debe recibir siempre un PDF, incluso si el sistema omitió el MIME.
      url = URL.createObjectURL(file.slice(0, file.size, 'application/pdf'));
      setPdf(url);
    }
    return () => {
      worker.current?.terminate();
      if (url) URL.revokeObjectURL(url);
      element.close();
    };
  }, [file]);

  return (
    <dialog className="qt-preview app-no-drag" ref={dialog} aria-label={file.name}
      onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <button className="qt-preview-close" type="button" aria-label="Cerrar" onClick={close}>
        <X size={20} strokeWidth={2.5} />
      </button>
      <div className="qt-preview-content">
        {failed ? <p role="alert">No se pudo previsualizar el archivo.</p>
          : pdf ? <iframe title={file.name} src={`${pdf}#toolbar=0&navpanes=0&view=FitH`} />
          : sheet ? <Worksheet sheet={sheet} select={index => worker.current?.postMessage(index)} />
          : <LoaderCircle size={30} className="qt-spin" aria-label="Cargando" />}
      </div>
    </dialog>
  );
}
