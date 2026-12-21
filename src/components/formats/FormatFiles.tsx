import { useState } from 'react';
import { ArrowRight, ChevronDown, CircleAlert, Upload, X } from 'lucide-react';
import type { FormatSource, FormatStage } from '../../formats';
import { FilePicker } from '../quotes/FilePicker';
import { QuoteProgress } from '../quotes/QuoteProgress';

const stages = {
  excel: { value: 15, label: 'Leyendo Excel…' },
  pdf: { value: 55, label: 'Leyendo PDF…' },
  units: { value: 85, label: 'Comparando unidades…' },
};

interface Props {
  original?: File;
  pdf?: File;
  analyzed: boolean;
  disabled: boolean;
  stage?: FormatStage;
  error: string;
  select: (files: File[], pdf: boolean) => void;
  remove: (pdf: boolean) => void;
  start: () => void;
}

function fileSize(file: File) {
  return file.size < 1048576 ? Math.ceil(file.size / 1024) + ' KB'
    : (file.size / 1048576).toLocaleString('es-PE', { maximumFractionDigits: 2 }) + ' MB';
}

export function FormatFiles({ original, pdf, analyzed, disabled, stage, error, select, remove, start }: Props) {
  return (
    <section className="fm-files" aria-label="Archivos de la cotización">
      <div className="fm-row">
        <h2>Archivos</h2>
        <span>Hasta 60 MB por archivo</span>
      </div>
      <div className="fm-pickers">
        {[false, true].map(isPdf => {
          const file = isPdf ? pdf : original;
          const title = isPdf ? 'PDF del ERP' : 'Excel original';
          return (
            <div className="fm-file" key={title}>
              <FilePicker pdf={isPdf} disabled={disabled} multiple={false} file={file} onSelect={select}
                hint={isPdf ? 'Selecciona o arrastra el PDF del ERP con texto seleccionable.'
                  : 'Selecciona o arrastra el Excel para recuperar las unidades y los metrados originales.'}>
                <strong>{file?.name || title}</strong>
                <span>{file ? title + ' · ' + fileSize(file) : isPdf ? 'Obligatorio' : 'Opcional'}</span>
                {!file && <Upload aria-hidden="true" size={18} />}
              </FilePicker>
              {file && (
                <button type="button" disabled={disabled} aria-label={'Quitar ' + file.name} title="Quitar archivo"
                  onClick={() => remove(isPdf)}><X size={17} /></button>
              )}
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="fm-warn"><CircleAlert size={16} />{error}</p>}
      <div className="fm-start">
        {stage ? <>
          <QuoteProgress value={stages[stage].value} />
          <span role="status">{stages[stage].label}</span>
        </> : (
          <button type="button" className="fm-primary" onClick={start} disabled={!pdf || disabled}>
            {analyzed ? 'Volver a la revisión' : 'Analizar cotización'} <ArrowRight size={18} />
          </button>
        )}
      </div>
    </section>
  );
}

export function FormatSummary({ data }: { data: FormatSource }) {
  const [showUnits, setShowUnits] = useState(false);
  const { unidades, totales, partidas } = data;
  const total = Number(totales.total_con_igv || totales.total).toLocaleString('en-US', { minimumFractionDigits: 2 });
  const changes = unidades?.cambios.length ?? 0;
  const matched = unidades && `${unidades.coincidencias} de ${partidas.length} partidas vinculadas al Excel`;
  const notices = [...(data.incidencias || []), ...data.avisos];
  if (unidades?.sinUsar) notices.push('Partidas del Excel sin vincular al PDF · ' + unidades.sinUsar);
  return (
    <>
      <div className="fm-summary" role="status">
        <b>Total{totales.total_con_igv && ' con IGV'} {data.moneda === 'SOLES' ? 'S/' : data.moneda} {total}</b>
        <span>{partidas.length === 1 ? '1 partida' : partidas.length + ' partidas'}</span>
        {unidades && (changes > 0 ? (
          <button type="button" className="fm-link" aria-expanded={showUnits} onClick={() => setShowUnits(!showUnits)}>
            {changes === 1 ? '1 unidad corregida' : changes + ' unidades corregidas'} <ChevronDown size={15} />
          </button>
        ) : <span>{matched}</span>)}
      </div>
      {showUnits && <div className="fm-unit-changes">
        <p>{matched}</p>
        <UnitChanges data={data} />
      </div>}
      {notices.length === 1 && <p className="fm-warn"><CircleAlert size={16} />{notices[0]}</p>}
      {notices.length > 1 && (
        <details className="fm-notices">
          <summary>{notices.length} avisos para revisar</summary>
          <ul className="light-scroll">{notices.map((msg, i) => <li key={i}>{msg}</li>)}</ul>
        </details>
      )}
    </>
  );
}

function UnitChanges({ data }: { data: FormatSource }) {
  const changes = new Map(data.unidades?.cambios.map(change => [change.item, change]));
  return (
    <div className="light-scroll">
      <table>
        <thead><tr><th>Ítem</th><th>Descripción</th><th>ERP</th><th>Cotización final</th></tr></thead>
        <tbody>
          {data.partidas.map(row => {
            const change = changes.get(row.item);
            if (!change) return null;
            return (
              <tr key={row.item}>
                <td>{row.item}</td><td>{row.descripcion}</td>
                <td>{change.cantidadERP ? `${change.cantidadERP} ${change.erp} × ${change.precioERP}` : change.erp}</td>
                <td><b>{change.cantidadERP ? `${row.cantidad} ${row.um} × ${row.precio}` : row.um}</b></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
