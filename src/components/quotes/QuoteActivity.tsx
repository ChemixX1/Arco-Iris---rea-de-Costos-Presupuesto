import { useEffect, useState } from 'react';
import type { QuoteStage } from '../../quotes';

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

  function start(source: File) {
    setFile(source);
    setRows(stageRows('analyze', 'active'));
  }

  function advance(key: Step, state: Row['state'] = 'active', label?: string) {
    setRows(stageRows(key, state, label));
  }

  useEffect(() => window.electronAPI?.quotes.onStage?.(stage => {
    // El último aviso del script puede llegar después del rechazo de la operación.
    setRows(previous => {
      const current = previous.findIndex(row => row.state === 'active' || row.state === 'error');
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
  }

  const fraction = rows.filter(row => row.state === 'done' || row.state === 'skipped').length / stages.length;
  return { rows, file, fraction, start, advance, fail, reset };
}

export function QuoteActivity({ rows, file }: { rows: Row[]; file?: File }) {
  return (
    <ol className="qt-log" aria-label={file ? `Proceso de carga de ${file.name}` : 'Proceso de carga'} aria-live="polite">
      {rows.map(({ key, label, state }, index) => (
        <li key={key} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
          <span className="qt-step-icon" aria-hidden="true">{index + 1}</span>
          <span className="qt-step-copy">
            {label}
            {state && state !== 'done' && state !== 'error' && <strong>{states[state]}</strong>}
          </span>
        </li>
      ))}
    </ol>
  );
}
