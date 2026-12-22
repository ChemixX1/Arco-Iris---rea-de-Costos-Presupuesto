import { useEffect, useRef } from 'react';
import { WandSparkles, X } from 'lucide-react';
import type { ExportResult, FormatSource, OutputKind } from '../../formats';
import { getCompanyLogo } from './companyLogos';

const base = '/tmp/formato-demo/';
type Example = { data: FormatSource; result: ExportResult };

async function sample(): Promise<Example> {
  const response = await fetch(base + 'resumen.json');
  if (!response.ok || !response.headers.get('content-type')?.includes('json'))
    throw new Error('Falta la cotización de prueba en tmp/formato-demo.');
  return response.json();
}

function filePath(result: ExportResult, name: string) {
  return base + result.folder + '/' + encodeURIComponent(name);
}

// Al igual que en Cotizaciones, la prueba solo se activa con el servidor de desarrollo.
export const simulation = import.meta.env.DEV && import.meta.env.VITE_FORMAT_DEMO !== 'false' ? {
  sample,
  async preview() {
    const { result } = await sample();
    const response = await fetch(filePath(result, result.name + '.pdf'));
    if (!response.ok) throw new Error('Falta el PDF de prueba.');
    return new Uint8Array(await response.arrayBuffer());
  },
  download(result: ExportResult, kind: OutputKind) {
    if (kind === 'folder' || kind === 'proformas') return;
    const name = kind === 'excel' ? result.excel : result.name + '.' + kind;
    if (!name) return;
    const link = document.createElement('a');
    link.href = filePath(result, name);
    link.download = name;
    link.click();
  },
} : undefined;

export function FormatSimulation({ data, close, start }: {
  data: FormatSource; close: () => void; start: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <div className="qt">
    <dialog ref={ref} className="qt-dialog qt-confirm" aria-labelledby="fm-example-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="qt-confirm-heading">
        <h2 id="fm-example-title">{data.codigo}</h2>
        <button className="qt-icon" aria-label="Cerrar" onClick={close}><X size={18} /></button>
      </div>
      <div className="qt-summary">
        <div className="qt-client-logo"><img src={getCompanyLogo('ajinomoto')} alt="" /></div>
        <div><strong>{data.fields.cliente}</strong><p>{data.fields.descripcion}</p></div>
      </div>
      <div className="qt-figures">
        <div>Partidas<b>{data.partidas.length}</b></div>
        <div>Vinculadas al Excel<b>{data.unidades?.coincidencias}</b></div>
        <div>Unidades corregidas<b>{data.unidades?.cambios.length}</b></div>
      </div>
      <div className="qt-row"><span>Total sin IGV</span>
        <strong>S/ {Number(data.totales.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
      </div>
      <div className="qt-row qt-dialog-actions">
        <button className="qt-primary" onClick={start}>Probar formato <WandSparkles size={20} /></button>
      </div>
    </dialog>
  </div>;
}
