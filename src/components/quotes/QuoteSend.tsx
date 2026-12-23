import { useEffect, useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { findPartner } from '../../data/partners';
import { getCompanyLogo } from '../formats/companyLogos';
import type { QuotePreview, Rates } from '../../quotes';

// Los importes ya se calcularon con Decimal. Conservar la precisión del precio unitario.
function amount(value: string) {
  const [whole, fraction = ''] = String(value).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + fraction.padEnd(2, '0');
}

const money = (value: string) => 'S/ ' + amount(value);

function UnitChanges({ data }: { data: QuotePreview }) {
  const changes = data.unitChanges;
  if (!changes?.length) return null;
  return (
    <section className="qt-money" aria-label="Unidades de medida">
      <div className="qt-row">
        <b>Unidades ajustadas al ERP</b>
        <span>{changes.length === 1 ? '1 partida' : `${changes.length} partidas`}</span>
      </div>
      {!!data.globalized && <div className="qt-conversion">
        Las partidas en HH, SC/D o sin unidad compatible se registran como 1 global por el importe de cada partida.
      </div>}
      {!!data.squareMeters && <div className="qt-conversion">
        M se registra como M2 con el mismo metrado. Verifica que corresponda cobrar por superficie.
      </div>}
      <details>
        <summary>Ver cambios por partida</summary>
        <div className="light-scroll">
          <table>
            <thead><tr><th>Partida</th><th>Archivo</th><th>ERP</th><th>P. unit. ERP</th></tr></thead>
            <tbody>
              {changes.map((line, i) => (
                <tr key={i}>
                  <td>{line.description}</td><td>{line.sourceQuantity} {line.sourceUnit.toLocaleUpperCase('es-PE')}</td>
                  <td>{line.quantity} {line.unit.toLocaleUpperCase('es-PE')}</td><td>{money(line.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Conversion({ data }: { data: QuotePreview }) {
  const { conversion, conversionRate } = data;
  if (!conversionRate) return null;
  const rate = <div className="qt-exchange-summary">Tipo de Cambio: {conversionRate} USD</div>;
  if (!conversion) return rate;
  return (
    <section className="qt-money" aria-label="Conversión a soles">
      {rate}
      <div className="qt-row">Costo directo por enviar</div>
      <p>US$ {amount(conversion.usd)} <span aria-hidden="true">→</span> <b>{money(conversion.pen)}</b></p>
      <details>
        <summary>Ver precios por partida</summary>
        <div className="light-scroll">
          <table>
            <thead><tr><th>Partida</th><th>Archivo</th><th>P. unit. US$</th><th>ERP</th><th>P. unit. S/</th><th>Parcial S/</th></tr></thead>
            <tbody>
              {conversion.lines.map((line, i) => (
                <tr key={i}>
                  <td>{line.description}</td><td>{line.sourceQuantity} {line.sourceUnit.toLocaleUpperCase('es-PE')}</td>
                  <td>{amount(line.priceUsd)}</td><td>{line.quantity} {line.unit.toLocaleUpperCase('es-PE')}</td>
                  <td>{amount(line.pricePen)}</td><td>{amount(line.subtotalPen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

interface SendProps {
  inDollars: boolean;
  data: QuotePreview;
  close: () => void;
  send: (rates: Rates) => void;
}

export function QuoteSend({data, close, send, inDollars}: SendProps) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return ()=>dialog?.close();
  },[]);

  const different=data.erpRates.some((v,i)=>v!==data.fileRates[i]);
  const [rates,setRates]=useState<Rates | null>(different?null:'erp');
  const code = data.code.trim();
  const title = /^\d{1,6}$/.test(code) ? 'CS-001-' + code.padStart(6, '0') : code || 'Nueva cotización';
  const changed = data.count - data.previous;
  const added = changed - data.updated;
  const slug = findPartner(data.client)?.slug;
  const logo = slug && getCompanyLogo(slug);
  const initials = data.client.trim().split(/\s+/).filter(word => word.length > 2)
    .slice(0, 2).map(word => word[0]).join('').toUpperCase();
  return (
    <dialog ref={ref} className="qt-dialog qt-confirm" aria-labelledby="qt-dest"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="qt-confirm-heading">
        <h2 id="qt-dest">{title}</h2>
        <button className="qt-icon" aria-label="Cerrar" onClick={close}><X size={18}/></button>
      </div>
      <div className="qt-summary">
        <div className="qt-client-logo" aria-hidden="true">
          {logo ? <img src={logo} alt="" /> : initials || data.client.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <strong>{data.client}</strong>
          <p><b>{data.subject}</b></p>
        </div>
      </div>
      <UnitChanges data={data} />
      {inDollars && <Conversion data={data} />}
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
            <input type="radio" name="rates" checked={rates===id} onChange={()=>setRates(id)}/>
            <b>{id==='erp'?'ERP':'Archivo'}</b>
            <small>Gastos {gg} % - Utilidad {u} % - Dcto. {d} %</small>
            <strong>{money(id==='erp'?data.erpTotal:data.fileTotal)}</strong>
          </label>;
        })}
      </fieldset> : <div className="qt-row"><span>Total sin IGV</span><strong>{money(data.erpTotal)}</strong></div>}
      <div className="qt-row qt-dialog-actions">
        {!changed && <button className="qt-secondary" onClick={close}>Cerrar</button>}
        {changed>0 ? <button className="qt-primary" disabled={!rates} onClick={()=>rates && send(rates)}>
          Subir Cotización
          <FileUp size={20}/>
        </button> : <strong>{data.kept ? 'Sin cambios para enviar' : 'Ya registrada'}</strong>}
      </div>
    </dialog>
  );
}
