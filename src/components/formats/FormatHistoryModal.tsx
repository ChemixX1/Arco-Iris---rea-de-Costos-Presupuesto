import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleAlert, FolderOpen, LoaderCircle, X } from 'lucide-react';
import type { FormatDetails, FormatHistorySummary, OutputKind } from '../../formats';
import pdfIcon from '../../assets/pdf.svg';
import wordIcon from '../../assets/word.svg';

const amountFmt = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const priceFmt = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 10 });
const qtyFmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 10 });

const INITIAL_PARTIDAS_BATCH = 20;
const PARTIDAS_BATCH_SIZE = 30;

function formatNum(value: string | undefined, formatter: Intl.NumberFormat) {
  if (value == null || !String(value).trim()) return '—';
  const num = Number(value);
  return Number.isFinite(num) ? formatter.format(num) : value;
}

function totalText(entry: FormatHistorySummary) {
  const raw = entry.totalConIgv || entry.total;
  const currency = entry.moneda === 'SOLES' ? 'S/' : entry.moneda || '';
  return `${currency ? currency + ' ' : ''}${formatNum(raw, amountFmt)}`;
}

function getError(e: unknown) {
  return e instanceof Error
    ? e.message.replace(/^.*?Error: /, '')
    : 'No se pudo cargar el detalle.';
}

const PartidasSection = memo(function PartidasSection({
  partidas,
}: {
  partidas: FormatDetails['partidas'];
}) {
  const [visibleCount, setVisibleCount] = useState(() =>
    Math.min(partidas.length, INITIAL_PARTIDAS_BATCH),
  );

  useEffect(() => {
    setVisibleCount(Math.min(partidas.length, INITIAL_PARTIDAS_BATCH));
  }, [partidas]);

  useEffect(() => {
    if (visibleCount >= partidas.length) return;
    const raf = window.requestAnimationFrame(() => {
      setVisibleCount(current => Math.min(partidas.length, current + PARTIDAS_BATCH_SIZE));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [visibleCount, partidas.length]);

  const visibleRows = visibleCount < partidas.length ? partidas.slice(0, visibleCount) : partidas;
  const loadingMore = visibleCount < partidas.length;
  const itemWidth = partidas.reduce((width, line) => Math.max(width, String(line.item).length), 5);

  return (
    <section className="fm-record-partidas" aria-label="Partidas de la cotización" aria-busy={loadingMore}>
      <div className="fm-record-section-head">
        <h3>Partidas de la cotización ({partidas.length})</h3>
        {loadingMore && <span>Cargando {visibleCount} de {partidas.length}…</span>}
      </div>
      <div className="fm-record-table fm-record-lines light-scroll" tabIndex={0}>
        <table aria-label="Partidas incluidas">
          <thead>
            <tr>
              <th scope="col" className="fm-record-item" style={{ width: `calc(${itemWidth}ch + 20px)` }}>Ítem</th>
              <th scope="col">Descripción</th>
              <th scope="col">UM</th>
              <th scope="col">Cantidad</th>
              <th scope="col">P. unitario</th>
              <th scope="col">Parcial</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((line, i) => (
              <Fragment key={`${line.item}-${i}`}>
                {line.agrupador && line.agrupador !== visibleRows[i - 1]?.agrupador && (
                  <tr className="fm-record-group">
                    <th colSpan={6}>{line.agrupador}</th>
                  </tr>
                )}
                <tr className="fm-record-line-row">
                  <td className="fm-tabular fm-record-item">{line.item}</td>
                  <td>{line.descripcion}</td>
                  <td className="fm-center">{line.um.toLocaleUpperCase('es-PE')}</td>
                  <td className="fm-right fm-tabular">{formatNum(line.cantidad, qtyFmt)}</td>
                  <td className="fm-right fm-tabular">{formatNum(line.precio, priceFmt)}</td>
                  <td className="fm-right fm-tabular fm-record-after">{formatNum(line.subtotal, amountFmt)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});

interface Props {
  entry: FormatHistorySummary;
  loadDetail: (entryId: string) => Promise<FormatDetails>;
  onOpen: (entry: FormatHistorySummary, kind: Exclude<OutputKind, 'proformas'>) => Promise<void>;
  onClose: () => void;
}

export function FormatHistoryModal({ entry, loadDetail, onOpen, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<FormatDetails>();
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState('');
  const [openError, setOpenError] = useState('');

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let active = true;
    setDetail(undefined);
    setDetailLoading(true);
    setDetailError('');
    loadDetail(entry.id)
      .then(data => {
        if (active) setDetail(data);
      })
      .catch(e => {
        if (active) setDetailError(getError(e));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [entry.id, loadDetail]);

  async function triggerOpen(kind: Exclude<OutputKind, 'proformas'>) {
    setOpenError('');
    try {
      await onOpen(entry, kind);
    } catch (e) {
      setOpenError(
        e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'No se pudo abrir el archivo.',
      );
    }
  }

  const headerFields: [string, string][] = [
    ['Código', entry.codigo],
    ['Empresa', entry.cliente],
    ['Fecha', entry.fecha],
    ['Cotización N.º', entry.cotizacion],
    ['Descripción', entry.descripcion],
    ['Moneda', entry.moneda],
    ['RUC', entry.ruc],
    ['Atención', entry.solicitante],
    [entry.totalConIgv ? 'Total con IGV' : 'Total sin IGV', totalText(entry)],
  ];

  const notices = detail ? [...detail.incidencias, ...detail.avisos] : [];
  const hasChanges = !!detail && (detail.fieldChanges.length > 0 || detail.unitChanges.length > 0);

  return (
    <dialog
      ref={dialog}
      className="fm-record app-no-drag"
      aria-label={`Detalle de ${entry.codigo}`}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="fm-record-body light-scroll">
        <button
          type="button"
          className="fm-record-close"
          aria-label="Cerrar detalle"
          onClick={onClose}
        >
          <X size={22} strokeWidth={2.4} />
        </button>

        <dl className="fm-record-header">
          {headerFields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || '—'}</dd>
            </div>
          ))}
        </dl>

        <div className="fm-record-files">
          <div className="fm-record-actions">
            <button type="button" className="fm-record-pill" onClick={() => void triggerOpen('pdf')}>
              <img src={pdfIcon} alt="" width={22} height={22} draggable={false} />
              <span>PDF</span>
            </button>
            <button type="button" className="fm-record-pill" onClick={() => void triggerOpen('docx')}>
              <img src={wordIcon} alt="" width={22} height={22} draggable={false} />
              <span>Word</span>
            </button>
            <button
              type="button"
              className="fm-record-pill"
              title={entry.folder}
              onClick={() => void triggerOpen('folder')}
            >
              <FolderOpen size={20} aria-hidden="true" />
              <span>Abrir carpeta</span>
            </button>
          </div>
          {openError && (
            <p role="alert" className="fm-warn">
              <CircleAlert size={16} />
              {openError}
            </p>
          )}
        </div>

        <section className="fm-record-section" aria-label="Datos cambiados">
          <div className="fm-record-section-head">
            <h3>Datos cambiados</h3>
          </div>

          {detailLoading ? (
            <div className="fm-record-loading" role="status">
              <LoaderCircle size={20} className="fm-spin" aria-hidden="true" />
              <span>Cargando detalle…</span>
            </div>
          ) : detailError ? (
            <p role="alert" className="fm-warn">
              <CircleAlert size={16} />
              {detailError}
            </p>
          ) : !hasChanges && !notices.length ? (
            <p className="fm-record-muted">
              No se modificaron datos respecto al PDF original del ERP.
            </p>
          ) : (
            detail && (
              <>
                {detail.fieldChanges.length > 0 && (
                  <div className="fm-record-block">
                    <h4>Campos de cabecera actualizados</h4>
                    <div className="fm-record-table light-scroll">
                      <table aria-label="Campos actualizados">
                        <thead>
                          <tr>
                            <th scope="col">Campo</th>
                            <th scope="col">Antes (PDF del ERP)</th>
                            <th scope="col">Cotización final</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.fieldChanges.map(change => (
                            <tr key={change.campo}>
                              <td className="fm-record-field">{change.campo}</td>
                              <td className="fm-record-before">{change.antes || 'Sin dato'}</td>
                              <td className="fm-record-after">{change.despues || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {detail.unitChanges.length > 0 && (
                  <div className="fm-record-block">
                    <h4>Unidades y metrados modificados</h4>
                    <div className="fm-record-table light-scroll">
                      <table aria-label="Unidades y metrados modificados">
                        <thead>
                          <tr>
                            <th scope="col" className="fm-record-item">Ítem</th>
                            <th scope="col">Descripción</th>
                            <th scope="col">En el ERP</th>
                            <th scope="col">Cotización final</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.unitChanges.map(change => (
                            <tr key={change.item}>
                              <td className="fm-tabular fm-record-item">{change.item}</td>
                              <td>{change.descripcion || '—'}</td>
                              <td className="fm-record-before fm-tabular">
                                {change.cantidadERP
                                  ? `${formatNum(change.cantidadERP, qtyFmt)} ${change.erp.toLocaleUpperCase('es-PE')} × ${formatNum(change.precioERP, priceFmt)}`
                                  : change.erp.toLocaleUpperCase('es-PE')}
                              </td>
                              <td className="fm-record-after fm-tabular">
                                {change.cantidadERP
                                  ? `${formatNum(change.cantidadFinal, qtyFmt)} ${change.original.toLocaleUpperCase('es-PE')} × ${formatNum(change.precioFinal, priceFmt)}`
                                  : change.original.toLocaleUpperCase('es-PE')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {notices.length > 0 && (
                  <div className="fm-record-block fm-record-alerts">
                    <h4>Avisos e incidencias</h4>
                    <ul className="fm-record-notices">
                      {notices.map((msg, i) => (
                        <li key={i}>{msg}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )
          )}
        </section>

        {detail && detail.partidas.length > 0 && <PartidasSection partidas={detail.partidas} />}
      </div>
    </dialog>
  );
}
