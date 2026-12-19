import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History, RefreshCw, Search, X } from 'lucide-react';
import type { QuoteReport } from '../../quotes';

const normalize = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const size = 6;

export function QuoteHistory({revision, select, disabled}: {
  revision:number; select:(code:string)=>void; disabled:boolean;
}) {
  const [rows,setRows]=useState<QuoteReport[]>([]);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  useEffect(()=>{
    let active=true;
    setBusy(true);
    setError('');
    const api=window.electronAPI?.quotes;
    if (!api) { setError('Abre la aplicación de escritorio.'); setBusy(false); return; }
    api.history().then(data=>{
      if(active){ setRows(data.slice(0, 50)); setPage(0); }
    }).catch((err:Error)=>{
      if(active) setError(err.message.replace(/^.*?Error: /,''));
    }).finally(()=>{if(active) setBusy(false);});
    return ()=>{ active=false; };
  },[revision,reload]);
  const filtered=rows.filter(r=>normalize([r.client,r.code,r.subject,r.state].join(' ')).includes(normalize(query.trim())));
  const offset=page*size;
  return (
    <section className="qt-panel qt-history qt-live" aria-label="Cotizaciones del ERP">
      <div className="qt-row qt-toolbar">
        <h2><History />Historial ERP</h2>
        <div className="qt-tools">
          <div className="qt-search">
            <Search size={16}/>
            <input aria-label="Buscar en el historial" placeholder="Buscar" value={query}
              onChange={e=>{setPage(0);setQuery(e.target.value);}} />
            {query && <button className="qt-icon" aria-label="Limpiar" onClick={()=>{setQuery('');setPage(0);}}><X size={14}/></button>}
          </div>
          <button className="qt-icon" aria-label="Actualizar" disabled={busy || disabled} onClick={()=>setReload(n=>n+1)}>
            <RefreshCw size={16} className={busy?'qt-spin':''}/>
          </button>
        </div>
      </div>
      {error ? <div className="qt-empty" role="alert">{error}</div> : filtered.length===0 ?
        <div className="qt-empty">{busy?'Conectando…':'Sin resultados'}</div> :
        <table><thead><tr><th>Código</th><th>Cliente</th><th>Descripción</th><th>Registro</th><th>Estado</th></tr></thead>
          <tbody>{filtered.slice(offset,offset+size).map(r=><tr key={r.code}>
            <td><button className="qt-open" disabled={disabled || r.state!=='EMITIDO'} onClick={()=>select(r.code)}>{r.code}</button></td>
            <td title={r.client}>{r.client}</td><td title={r.subject}>{r.subject}</td>
            <td>{r.date.split(' ')[0]}</td><td>{r.state}</td>
          </tr>)}</tbody>
        </table>}
      {!error && filtered.length>size && <div className="qt-pages">
        {offset+1} – {Math.min(offset+size,filtered.length)} de {filtered.length}
        <button className="qt-icon" disabled={!page} aria-label="Anterior" onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button>
        <button className="qt-icon" disabled={offset+size>=filtered.length} aria-label="Siguiente" onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button>
      </div>}
    </section>
  );
}
