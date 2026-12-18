import { Fragment } from 'react';
import type { Fields, FormatSource } from '../../formats';
import logo from '../../assets/arco-iris-print.jpg';

interface Props {
  fields?: Fields;
  data?: FormatSource;
  original: boolean;
  full?: boolean;
}

const amount = (n?: string) => n ? Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) : '—';

export function FormatPreview({ data, fields: f, original, full }: Props) {
  const list = data?.partidas ?? [];
  const rows = full ? list : list.slice(0, 5);
  const t = data?.totales;
  return (
    <div className={'fm-canvas' + (original ? ' is-erp' : '')}>
      <div className="fm-paper">
        <div className="fm-letterhead">
          <img src={logo} alt="Arco Iris" />
          {original ? <><span>Servicios de mantenimiento industrial<br/>RUC 20502475623</span>
            <b>COTIZACIÓN<br/>{data?.codigo || 'CS-001-______'}</b></> :
            <i>COM-FR-001 Cotización rev.0<br/>20/04/2026</i>}
        </div>
        {!original && <h3>COTIZACIÓN N° {f?.cotizacion || data?.codigo || '____ – ____'}</h3>}
        <p>Fecha <u>{f?.fecha || '____ / ____ / ______'}</u></p>
        <div className="fm-details">
          <div><b>Cliente</b> {f?.cliente || '______________________'}</div>
          {!original && <><div><b>RUC</b> {f?.ruc || '—'}</div><div><b>Dirección</b> {f?.direccion || '—'}</div></>}
          <div><b>Atención</b> {f?.solicitante || '—'}</div>
          <div><b>Asunto</b> {f?.descripcion || '______________________'}</div>
          <div><b>{original ? 'Moneda' : 'CAIM'}</b> {(original ? data?.moneda : data?.codigo) || '—'}</div>
        </div>
        {!original && <><strong>ALCANCE</strong><p>{f?.alcance || f?.descripcion || '—'}</p><strong>PROPUESTA ECONÓMICA</strong></>}
        <table>
          <thead><tr>{['Ítem', 'Descripción', 'Und', 'Cant', 'P. unit.', 'Total'].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {!data && Array.from({ length: 6 }, (_, i) =>
              <tr key={i} className="fm-blank">{[0, 1, 2, 3, 4, 5].map(j => <td key={j}><i /></td>)}</tr>)}
            {rows.map((r, i) => <Fragment key={r.item}>
              {r.item.split('.')[0] !== rows[i - 1]?.item.split('.')[0] && <tr className="fm-group">
                <td>{r.item.split('.')[0]}</td><td colSpan={5}>{r.agrupador}</td>
              </tr>}
              <tr><td>{r.item}</td><td>{r.descripcion}</td><td>{r.um}</td><td>{amount(r.cantidad)}</td>
                <td>{amount(r.precio)}</td><td>{amount(r.subtotal)}</td></tr>
            </Fragment>)}
            {list.length > rows.length && <tr><td colSpan={6}>+ {list.length - rows.length} partidas</td></tr>}
            {full && t && <>
              <tr><td colSpan={5}>Costo directo</td><td>{amount(t.subtotal)}</td></tr>
              <tr><td colSpan={5}>Gastos generales</td><td>{amount(t.gastos)}</td></tr>
              <tr><td colSpan={5}>Utilidad</td><td>{amount(t.utilidad)}</td></tr>
              <tr><td colSpan={5}>Descuento</td><td>{amount(t.descuento)}</td></tr>
            </>}
            <tr className="fm-total"><td colSpan={5}>Valor de la oferta · {data?.moneda}</td><td>{amount(t?.total)}</td></tr>
          </tbody>
        </table>
        {full && f && (original ? <p>{data?.observacion}</p> : <>
          <strong>Arco Iris Maquiservicios EIRL proporcionará</strong><p>{f.incluye || '—'}</p>
          <strong>El cliente proporcionará</strong><p>{f.aporta || '—'}</p>
          <strong>Exclusiones</strong><p>{f.consideraciones || '—'}</p>
          <strong>Condiciones comerciales</strong>
          <p>Forma de pago · {f.pago || '—'}<br/>Validez · {f.validez || '—'}<br/>Inicio · {f.inicio || '—'}<br/>Ejecución · {f.entrega || '—'}</p>
        </>)}
        <footer>ARCO IRIS MAQUISERVICIOS E.I.R.L. <span>{original ? 'ERP' : 'COM-FR-001'}</span></footer>
      </div>
    </div>
  );
}
