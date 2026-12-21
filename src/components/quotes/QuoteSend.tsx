import { useEffect, useRef, useState } from 'react';
import { CloudUpload, X } from 'lucide-react';
import type { QuotePreview, Rates } from '../../quotes';

const money = (value:string) => 'S/ ' + Number(value).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});

export function QuoteSend({data, fileName, busy, close, send}:{
  data: QuotePreview; fileName:string; busy:boolean; close:()=>void; send:(rates:Rates)=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const different=data.erpRates.some((v,i)=>v!==data.fileRates[i]);
  const [rates,setRates]=useState<Rates | null>(different?null:'erp');
  useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return ()=>dialog?.close();
  },[]);
  const changed = data.count - data.previous;
  const added = changed - data.updated;
  return (
    <dialog ref={ref} className="qt-dialog qt-confirm" aria-labelledby="qt-dest"
      onCancel={event=>{event.preventDefault();if(!busy)close();}}>
      <div className="qt-row">
        <h2 id="qt-dest">{data.code || 'Nueva cotización'}</h2>
        <button className="qt-icon" disabled={busy} aria-label="Cerrar" onClick={close}><X size={18}/></button>
      </div>
      <div className="qt-summary">
        <strong>{data.client}</strong><p>{data.subject}</p>
        <p className="qt-source-name">{fileName}</p>
      </div>
      {data.conversionRate && <p className="qt-conversion">Precios en dólares convertidos a soles · TC {data.conversionRate}</p>}
      {data.kept > 0 && <p className="qt-conversion">Diferencias en las que se conserva el ERP · {data.kept}</p>}
      <div className={data.updated ? 'qt-figures qt-with-updates' : 'qt-figures'}>
        <div>Sin cambios<b>{data.previous}</b></div>
        {data.updated > 0 && <div>Reemplazos<b>{data.updated}</b></div>}
        <div>Nuevas<b>{added}</b></div>
        <div>Total de partidas<b>{data.count}</b></div>
      </div>
      {different && changed>0 ? <fieldset className="qt-rates">
        <legend>Importes sin IGV</legend>
        {(['erp','file'] as const).map(id=>{
          const [gg,u,d]=id==='erp'?data.erpRates:data.fileRates;
          return <label key={id}>
            <input type="radio" name="rates" checked={rates===id} disabled={busy} onChange={()=>setRates(id)}/>
            <span><b>{id==='erp'?'ERP':'Archivo'}</b><small>Gastos {gg} % · Utilidad {u} % · Dcto. {d} %</small></span>
            <strong>{money(id==='erp'?data.erpTotal:data.fileTotal)}</strong>
          </label>;
        })}
      </fieldset> : <div className="qt-row"><span>Total sin IGV</span><strong>{money(data.erpTotal)}</strong></div>}
      <div className="qt-row qt-dialog-actions">
        <button className="qt-secondary" disabled={busy} onClick={close}>{changed ? 'Cancelar' : 'Cerrar'}</button>
        {changed>0 ? <button className="qt-primary" disabled={busy || !rates} onClick={()=>rates && send(rates)}>
          {busy?'Enviando…':'Enviar al ERP'} <CloudUpload size={17}/>
        </button> : <strong>{data.kept ? 'Sin cambios para enviar' : 'Ya registrada'}</strong>}
      </div>
    </dialog>
  );
}
