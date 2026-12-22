import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import type { ExcelRepair, LocalQuoteReview, QuoteStage } from '../../quotes';
import { useQuoteError } from './QuoteNotices';

type Step = 'analyze' | QuoteStage;
const stages: { key: Step; label: string }[] = [
  { key: 'analyze', label: 'Analizar el archivo' },
  { key: 'read', label: 'Leer los datos de la cotización' },
  { key: 'structure', label: 'Estructurar las partidas' },
  { key: 'validate', label: 'Validar cantidades e importes' },
  { key: 'erp', label: 'Preparar el envío al ERP' },
  { key: 'send', label: 'Subir la cotización al ERP' },
];
const states = {
  active: 'En curso',
  paused: 'Por confirmar',
  skipped: 'Sin cambios',
  unavailable: 'No se envió la cotización',
};
type Row = { key: Step; label: string; state?: keyof typeof states | 'done' | 'error'; error?: string };

function stageRows(key: Step, state: Row['state'], label?: string, error?: string) {
  const current = stages.findIndex(stage => stage.key === key);
  return stages.map((stage, i): Row => {
    if (i < current) return { ...stage, state: 'done' };
    if (i === current) return { ...stage, state, label: label ?? stage.label, error };
    return stage;
  });
}

export function useQuoteActivity() {
  const [rows, setRows] = useState<Row[]>(stages);
  const [file, setFile] = useState<File>();
  const [repair, setRepair] = useState<ExcelRepair>();
  const [local, setLocal] = useState<LocalQuoteReview>();

  function start(source?: File) {
    setFile(source);
    setRepair(undefined);
    setLocal(undefined);
    setRows(stageRows('analyze', 'active'));
  }

  function advance(key: Step, state: Row['state'] = 'active', label?: string) {
    setRows(stageRows(key, state, label));
  }

  useEffect(() => window.electronAPI?.quotes.onStage?.(stage => {
    // El paso de envío solo se activa tras confirmar en el modal.
    if (stage === 'send') return;
    // El último aviso del script puede llegar después del rechazo de la operación.
    setRows(previous => {
      const current = previous.findIndex(row => row.state === 'active' || row.state === 'error');
      if (stage === 'repair') {
        return previous.map(row => row.state === 'active' ? { ...row, label: 'Corrección del Excel' } : row);
      }
      if (current < 0 || previous.findIndex(row => row.key === stage) <= current) return previous;
      return stageRows(stage, previous[current].state, undefined, previous[current].error);
    });
  }), []);

  function fail(error: string) {
    setRows(previous => previous.map(item => item.state === 'active' ? { ...item, state: 'error', error } : item));
  }

  function reset() {
    setRows(stages);
    setFile(undefined);
    setRepair(undefined);
    setLocal(undefined);
  }

  const fraction = rows.filter(row => row.state === 'done' || row.state === 'skipped'
    || (row.key === 'erp' && row.state === 'paused')).length / stages.length;
  return { rows, file, fraction, start, advance, fail, reset, repair, setRepair, local, setLocal };
}

export function LocalSummary({ review }: { review: LocalQuoteReview }) {
  const total = review.total && Number(review.total).toLocaleString('es-PE', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  return (
    <div className="qt-repair" role="status">
      <strong>Validación local completada</strong>
      <span>
        {review.count === 1 ? '1 partida validada' : `${review.count} partidas validadas`}
        {review.date && ` · Fecha ${review.date}`}
        {review.conversionRate && ` · US$ 1 = S/ ${review.conversionRate}`}
        {total && ` · Total sin IGV S/ ${total}`}
      </span>
    </div>
  );
}

export function RepairSummary({ repair }: { repair: ExcelRepair }) {
  const notify = useQuoteError();
  const { headers, normalize, recalculate } = repair.changes;
  const changes = [
    headers && (headers === 1 ? '1 encabezado' : `${headers} encabezados`),
    normalize && (normalize === 1 ? '1 valor numérico' : `${normalize} valores numéricos`),
    recalculate && (recalculate === 1 ? '1 fórmula recalculada' : `${recalculate} fórmulas recalculadas`),
  ].filter(Boolean).join(' · ');
  return (
    <div className="qt-repair" role="status">
      <strong>{repair.withAI ? 'Excel corregido con IA' : 'Excel corregido localmente'}</strong>
      <span>{changes} · {repair.count === 1 ? '1 partida validada' : `${repair.count} partidas validadas`}</span>
      <span>Se guardó <b>{repair.name}</b> junto al original.</span>
      <button type="button" onClick={() => window.electronAPI?.quotes.revealRepair(repair.name)
        .catch(() => notify('No se pudo localizar la copia corregida. Comprueba la carpeta del original.'))}>
        <FolderOpen size={16} /> Mostrar en carpeta
      </button>
    </div>
  );
}

export function QuoteActivity({ rows, file }: { rows: Row[]; file?: File }) {
  return (
    <ol className="qt-log" aria-label={file ? `Proceso de carga de ${file.name}` : 'Proceso de carga'} aria-live="polite">
      {rows.map(({ key, label, state, error }, index) => (
        <li key={key} data-state={state} aria-current={state === 'active' || state === 'paused' ? 'step' : undefined}>
          <span className="qt-step-icon" aria-hidden="true">{index + 1}</span>
          <span className="qt-step-copy">
            {label}
            {state && state !== 'done' && state !== 'error' && <strong>{states[state]}</strong>}
            {state === 'error' && error && <strong title={error}>{error}</strong>}
          </span>
        </li>
      ))}
    </ol>
  );
}
