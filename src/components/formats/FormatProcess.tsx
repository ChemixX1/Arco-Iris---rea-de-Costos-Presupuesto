import { AnimatePresence, motion } from 'framer-motion';
import type { FormatHistorySummary, OutputKind } from '../../formats';
import { QuoteProgress } from '../quotes/QuoteProgress';
import excelIcon from '../../assets/excel.svg';
import pdfIcon from '../../assets/pdf.svg';
import wordIcon from '../../assets/word.svg';

export type FormatProcessStep = 'excel' | 'pdf' | 'units' | 'validate' | 'export' | 'save';
export type FormatStepState = 'active' | 'paused' | 'skipped' | 'done' | 'error';

export interface FormatStepRow {
  key: FormatProcessStep;
  label: string;
  state?: FormatStepState;
  note?: string;
  error?: string;
}

export const FORMAT_STEPS: { key: FormatProcessStep; label: string }[] = [
  { key: 'excel', label: 'Leer Excel original' },
  { key: 'pdf', label: 'Leer PDF del ERP' },
  { key: 'units', label: 'Comparar unidades y metrados' },
  { key: 'validate', label: 'Validar partidas e importes' },
  { key: 'export', label: 'Generar Word y PDF' },
  { key: 'save', label: 'Guardar en OneDrive' },
];

const stateText: Record<Exclude<FormatStepState, 'done' | 'error'>, string> = {
  active: 'En curso',
  paused: 'Por confirmar',
  skipped: 'Opcional · Sin adjunto',
};

export function createFormatRows(): FormatStepRow[] {
  return FORMAT_STEPS.map(step => ({ ...step }));
}

export function buildFormatRows(
  activeKey: FormatProcessStep,
  activeState: FormatStepState,
  options: { hasExcel: boolean; error?: string; pausedNote?: string },
): FormatStepRow[] {
  const index = FORMAT_STEPS.findIndex(step => step.key === activeKey);
  return FORMAT_STEPS.map((step, i) => {
    if (!options.hasExcel && (step.key === 'excel' || step.key === 'units')) {
      return {
        key: step.key,
        label: step.label,
        state: 'skipped',
        note: step.key === 'excel' ? 'Opcional · Sin adjunto' : 'Sin comparación',
      };
    }
    if (i < index) return { key: step.key, label: step.label, state: 'done' };
    if (i === index) {
      return {
        key: step.key,
        label: step.label,
        state: activeState,
        note: activeState === 'paused' ? options.pausedNote : undefined,
        error: activeState === 'error' ? options.error : undefined,
      };
    }
    return { key: step.key, label: step.label };
  });
}

function FolderArt() {
  return (
    <svg width="46" height="46" viewBox="0 0 64 64" fill="none" aria-hidden="true" className="fm-ready-icon">
      <defs>
        <linearGradient id="fm-folder-back" x1="8" y1="12" x2="54" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFCA4A" />
          <stop offset="1" stopColor="#E69A15" />
        </linearGradient>
        <linearGradient id="fm-folder-front" x1="8" y1="22" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFD970" />
          <stop offset="0.55" stopColor="#FBB82D" />
          <stop offset="1" stopColor="#E5950E" />
        </linearGradient>
      </defs>
      <path
        d="M6 16C6 12.6863 8.68629 10 12 10H24.6C26.4472 10 28.1924 10.8511 29.3284 12.3069L31.4716 15.0531C32.6076 16.5089 34.3528 17.36 36.2 17.36H52C55.3137 17.36 58 20.0463 58 23.36V48C58 51.3137 55.3137 54 52 54H12C8.68629 54 6 51.3137 6 48V16Z"
        fill="url(#fm-folder-back)"
      />
      <rect x="11" y="19" width="42" height="12" rx="3" fill="#FFFDF5" />
      <path
        d="M4.5 27.5C4.5 24.4624 6.96243 22 10 22H54C57.0376 22 59.5 24.4624 59.5 27.5L57.2 48.6C56.8669 51.6736 54.2738 54 51.1823 54H12.8177C9.72617 54 7.13314 51.6736 6.80001 48.6L4.5 27.5Z"
        fill="url(#fm-folder-front)"
      />
    </svg>
  );
}

function moneyLabel(entry: FormatHistorySummary) {
  const value = Number(entry.totalConIgv || entry.total);
  const formatted = Number.isFinite(value)
    ? value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : entry.totalConIgv || entry.total;
  const currency = entry.moneda === 'SOLES' ? 'S/' : entry.moneda || '';
  return `${entry.totalConIgv ? 'Total con IGV ' : 'Total '}${currency ? currency + ' ' : ''}${formatted}`;
}

interface Props {
  rows: FormatStepRow[];
  progress: number;
  running: boolean;
  completing: boolean;
  hasError: boolean;
  readyEntry?: FormatHistorySummary;
  canGenerate: boolean;
  onGenerate: () => void;
  onReset: () => void;
  onOpen: (kind: OutputKind) => void;
  onInspect: (entry: FormatHistorySummary) => void;
}

export function FormatProcess({
  rows,
  progress,
  running,
  completing,
  hasError,
  readyEntry,
  canGenerate,
  onGenerate,
  onReset,
  onOpen,
  onInspect,
}: Props) {
  const showReady = !!readyEntry && !running && !completing;
  const changesCount = readyEntry?.changeCount ?? 0;
  const noticesCount = readyEntry?.noticeCount ?? 0;
  const shortFolder = readyEntry
    ? readyEntry.folder.split(/[\\/]/).slice(-3).join(' / ')
    : '';

  return (
    <section className="fm-process" aria-label="Generación de la cotización">
      <AnimatePresence mode="wait" initial={false}>
        {showReady && readyEntry ? (
          <motion.div
            key="fm-ready"
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fm-ready"
          >
            <div className="fm-ready-head">
              <h2>Acá tienes la cotización lista</h2>
              <p className="fm-ready-meta">
                <strong>{readyEntry.codigo}</strong>
                <span>·</span>
                <span>{readyEntry.cliente}</span>
                <span>·</span>
                <span className="fm-tabular">{moneyLabel(readyEntry)}</span>
                {(changesCount > 0 || noticesCount > 0) && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      className="fm-ready-detail-link"
                      onClick={() => onInspect(readyEntry)}
                    >
                      {changesCount > 0
                        ? changesCount === 1
                          ? 'Ver 1 dato cambiado'
                          : `Ver ${changesCount} datos cambiados`
                        : noticesCount === 1
                          ? 'Ver 1 aviso'
                          : `Ver ${noticesCount} avisos`}
                    </button>
                  </>
                )}
              </p>
            </div>

            <div className="fm-ready-grid">
              <button
                type="button"
                className="fm-ready-card fm-zoom"
                onClick={() => onOpen('pdf')}
              >
                <img src={pdfIcon} alt="" draggable={false} className="fm-ready-icon" />
                <span className="fm-ready-card-title">PDF generado</span>
                <span className="fm-ready-card-sub" title={readyEntry.pdfName}>
                  {readyEntry.pdfName}
                </span>
              </button>

              <button
                type="button"
                className="fm-ready-card fm-zoom"
                onClick={() => onOpen('docx')}
              >
                <img src={wordIcon} alt="" draggable={false} className="fm-ready-icon" />
                <span className="fm-ready-card-title">Word generado</span>
                <span className="fm-ready-card-sub" title={readyEntry.docxName}>
                  {readyEntry.docxName}
                </span>
              </button>

              <button
                type="button"
                className="fm-ready-card fm-zoom"
                title={readyEntry.folder}
                onClick={() => onOpen('folder')}
              >
                <FolderArt />
                <span className="fm-ready-card-title">Abrir carpeta</span>
                <span className="fm-ready-card-sub" title={readyEntry.folder}>
                  {shortFolder}
                </span>
              </button>
            </div>

            {readyEntry.excelName && (
              <div className="fm-ready-extra">
                <button
                  type="button"
                  className="fm-ready-excel-link"
                  onClick={() => onOpen('excel')}
                >
                  <img src={excelIcon} alt="" width={18} height={18} draggable={false} />
                  <span>Abrir Excel guardado · {readyEntry.excelName}</span>
                </button>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="fm-loader"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="qt-state fm-state"
          >
            {completing ? (
              <div className="qt-upload fm-complete-badge" data-success="true">
                <svg className="qt-upload-check" viewBox="0 0 100 100" aria-hidden="true">
                  <path pathLength="1" d="M25 51 42 68 76 33" />
                </svg>
                <div role="status" aria-live="polite">
                  <strong>Cotización lista</strong>
                </div>
              </div>
            ) : (
              <QuoteProgress value={progress} />
            )}

            <ol className="qt-log fm-log" aria-label="Proceso de generación" aria-live="polite">
              {rows.map(({ key, label, state, note }, index) => (
                <li
                  key={key}
                  data-state={state}
                  aria-current={state === 'active' || state === 'paused' ? 'step' : undefined}
                >
                  <span className="qt-step-icon" aria-hidden="true">{index + 1}</span>
                  <span className="qt-step-copy">
                    {label}
                    {state && state !== 'done' && state !== 'error' && (
                      <strong>{note || stateText[state]}</strong>
                    )}
                    {state === 'error' && <strong>Error</strong>}
                  </span>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="fm-cta-wrap">
        {showReady ? (
          <button
            type="button"
            className="fm-cta fm-zoom"
            onClick={onReset}
          >
            Nueva cotización
          </button>
        ) : (
          <button
            type="button"
            className="fm-cta fm-zoom"
            disabled={!canGenerate || running || completing}
            onClick={onGenerate}
          >
            {running || completing ? 'Generando…' : hasError ? 'Reintentar' : 'Generar cotización'}
          </button>
        )}
      </div>
    </section>
  );
}
