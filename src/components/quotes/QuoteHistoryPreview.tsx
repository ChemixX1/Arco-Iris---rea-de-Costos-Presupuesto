import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FileX2, LoaderCircle, X } from 'lucide-react';
import type { QuoteReport, QuoteReportLine } from '../../quotes';
import './quoteFilePreview.css';
import './quoteHistoryPreview.css';

const amount = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const price = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 10 });
const quantity = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 10 });

function formatNumber(value: string | undefined, format: Intl.NumberFormat) {
  if (value == null || !String(value).trim()) return '—';
  return Number.isFinite(Number(value)) ? format.format(Number(value)) : value;
}

function Lines({ lines = [], pending }: { lines?: QuoteReportLine[]; pending: boolean }) {
  return (
    <table aria-label="Partidas">
      <thead>
        <tr>
          <th scope="col">Ítem</th>
          <th scope="col">Código</th>
          <th scope="col">Descripción</th>
          <th scope="col">UM</th>
          <th scope="col">Cantidad</th>
          <th scope="col">P. unitario</th>
          <th scope="col">Parcial</th>
        </tr>
      </thead>
      <tbody>
        {!lines.length && (
          <tr><td colSpan={7} className="qt-record-empty">
            {pending ? <LoaderCircle className="qt-spin" size={26} aria-label="Cargando partidas" />
              : <FileX2 size={30} role="img" aria-label="Partidas no disponibles" />}
          </td></tr>
        )}
        {lines.map((line, i) => {
          const partial = Number(line.cantidad) * Number(line.precio);
          const computed = String(line.cantidad).trim() && String(line.precio).trim() && Number.isFinite(partial)
            ? amount.format(partial) : '—';
          return (
            <Fragment key={i}>
              {line.agrupador && line.agrupador !== lines[i-1]?.agrupador && (
                <tr className="qt-record-group"><th colSpan={7}>{line.agrupador}</th></tr>
              )}
              <tr>
                <td>{line.item || i + 1}</td>
                <td>{line.codigo || '—'}</td>
                <td>{line.descripcion}</td>
                <td>{line.um}</td>
                <td>{formatNumber(line.cantidad, quantity)}</td>
                <td>{formatNumber(line.precio, price)}</td>
                <td>{line.subtotal != null ? formatNumber(line.subtotal, amount) : computed}</td>
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

export function QuoteHistoryPreview({ report, demo, close }: {
  report: QuoteReport; demo: boolean; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState(report);
  const [pending, setPending] = useState(!demo && !report.lines);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (demo) return;
    let active = true;
    async function load() {
      const api = window.electronAPI?.quotes;
      if (!api) return;
      // Durante una actualización en caliente, el preload anterior solo expone history.
      let data: QuoteReport | null;
      if (api.detail) {
        data = await api.detail(report.code);
      } else {
        const matches = (await api.history('dashboard')).filter(row => row.code === report.code);
        data = matches.length === 1 && matches[0].client === report.client ? matches[0] : null;
      }
      if (active && data?.code === report.code) setDetail({ ...report, ...data, lines: data.lines ?? report.lines });
    }
    void load().catch(() => {}).finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [report, demo]);

  const fields = [
    ['Código', detail.code], ['Empresa', detail.client], ['Fecha', detail.date.split(' ')[0]],
    ['Área', detail.area], ['Descripción', detail.subject], ['Estado', detail.state],
    ['Solicitante', detail.requester], ['Condición de pago', detail.payment],
    ['Total sin IGV', typeof detail.amount === 'number' && Number.isFinite(detail.amount)
      ? 'S/ ' + amount.format(detail.amount) : null],
  ];
  return (
    <dialog ref={dialog} className="qt-preview qt-record app-no-drag" aria-label={report.code}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="qt-record-body">
        <button type="button" className="qt-preview-close" aria-label="Cerrar" onClick={close}>
          <X size={22} strokeWidth={2.4} />
        </button>
        <dl className="qt-record-header">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || '—'}</dd>
            </div>
          ))}
        </dl>
        <div className="qt-record-table light-scroll" tabIndex={0} aria-busy={pending}>
          <Lines lines={detail.lines} pending={pending} />
        </div>
      </div>
    </dialog>
  );
}
