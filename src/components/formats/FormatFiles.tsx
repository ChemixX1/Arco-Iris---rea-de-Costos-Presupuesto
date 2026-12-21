import { CircleAlert, X } from 'lucide-react';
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
  data?: FormatSource;
  disabled: boolean;
  stage?: FormatStage;
  error: string;
  select: (files: File[], pdf: boolean) => void;
  remove: (pdf: boolean) => void;
  start: () => void;
}

export function FormatFiles({ original, pdf, data, disabled, stage, error, select, remove, start }: Props) {
  return (
    <section className="fm-card fm-files" aria-label="Archivos de la cotización">
      <div className="fm-pickers">
        {[false, true].map(isPdf => {
          const file = isPdf ? pdf : original;
          const title = isPdf ? 'Formato ERP' : 'Archivo original';
          return (
            <div className="fm-file" key={title}>
              <h2>{title}</h2>
              <FilePicker pdf={isPdf} disabled={disabled} multiple={false} file={file} onSelect={select} />
              <div className="fm-file-caption">
                {file ? <>
                  <span>{file.size < 1048576 ? Math.ceil(file.size / 1024) + ' KB'
                    : (file.size / 1048576).toLocaleString('es-PE', { maximumFractionDigits: 2 }) + ' MB'}</span>
                  <button type="button" className="fm-link" disabled={disabled} aria-label={'Quitar ' + file.name}
                    onClick={() => remove(isPdf)}><X size={14} /> Quitar</button>
                </> : isPdf ? 'PDF con texto seleccionable · Hasta 60 MB' : 'Excel opcional para recuperar las unidades originales'}
              </div>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="fm-warn"><CircleAlert size={16} />{error}</p>}
      {data ? <FormatSummary data={data} /> : (
        <div className="fm-start">
          <QuoteProgress value={stage ? stages[stage].value : 0} />
          <button type="button" className="fm-primary" onClick={start} disabled={!pdf || disabled}>
            {stage ? stages[stage].label : 'Empezar'}
          </button>
        </div>
      )}
    </section>
  );
}

function FormatSummary({ data }: { data: FormatSource }) {
  const { unidades, totales, partidas } = data;
  const total = Number(totales.total_con_igv || totales.total).toLocaleString('en-US', { minimumFractionDigits: 2 });
  const changes = new Map(unidades?.cambios.map(change => [change.item, change.erp]));
  return (
    <>
      <div className="fm-summary" role="status">
        <QuoteProgress value={100} />
        <div>
          <b>{data.codigo} · {partidas.length === 1 ? '1 partida' : partidas.length + ' partidas'}</b>
          <p>{unidades
            ? `${unidades.coincidencias} de ${partidas.length} partidas identificadas en el Excel`
            : 'Se conservan las unidades del PDF.'}</p>
        </div>
        <div className="fm-total-amount">
          <p>Valor de la oferta{totales.total_con_igv && ' con IGV'}</p>
          <b>{data.moneda === 'SOLES' ? 'S/' : data.moneda} {total}</b>
        </div>
      </div>
      {unidades && (changes.size > 0 ? (
        <details className="fm-unit-changes">
          <summary>{changes.size === 1 ? '1 unidad corregida' : changes.size + ' unidades corregidas'} según el Excel</summary>
          <div className="light-scroll">
            <table>
              <thead><tr><th>Ítem</th><th>Descripción</th><th>ERP</th><th>Unidad final</th></tr></thead>
              <tbody>
                {partidas.filter(row => changes.has(row.item)).map(row => (
                  <tr key={row.item}>
                    <td>{row.item}</td><td>{row.descripcion}</td><td>{changes.get(row.item)}</td><td><b>{row.um}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : <p className="fm-note">No se cambiaron unidades.</p>)}
      {!!unidades?.sinUsar && <p className="fm-note">Partidas del Excel sin vincular al PDF · {unidades.sinUsar}</p>}
      {[...(data.incidencias || []), ...data.avisos].map((msg, i) => (
        <p className="fm-warn" key={i}><CircleAlert size={16} />{msg}</p>
      ))}
    </>
  );
}
