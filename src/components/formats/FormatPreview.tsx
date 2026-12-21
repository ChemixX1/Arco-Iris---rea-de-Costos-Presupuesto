import { Fragment } from 'react';
import type { Fields, FormatSource } from '../../formats';
import kallpaLogo from './Assets Formato/Arcoiris_Maquiservicios.svg';
import kallpaSignature from './Assets Formato/Firma Gerente General.svg';
interface Props {
  fields?: Fields;
  data?: FormatSource;
  full?: boolean;
}

const amount = (n?: string) =>
  n ? Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 10 }) : '—';

function KallpaList({ value }: { value?: string }) {
  const lines = value?.split(/\r?\n/).map(s => s.trim().replace(/^[-–•]\s*/, '')).filter(Boolean);
  return lines?.length ? (
    <ul className="fm-kallpa-list">
      {lines.map((line, index) => <li key={index}>{line}</li>)}
    </ul>
  ) : <p>—</p>;
}

function KallpaClosing({ fields: f }: { fields: Fields }) {
  const closing = f.cierre.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  return (
    <>
      <b className="fm-kallpa-label">Arco Iris Maquiservicios EIRL proporcionará:</b>
      <KallpaList value={f.incluye} />
      <b className="fm-kallpa-label">El cliente proporcionará:</b>
      <KallpaList value={f.aporta} />
      <b className="fm-kallpa-label">EXCLUSIONES:</b>
      <KallpaList value={f.consideraciones} />
      <h4 className="fm-kallpa-dark">Condiciones Comerciales:</h4>
      <ol className="fm-kallpa-conditions">
        <li><b>Forma de Pago:</b> {f.pago || '—'}</li>
        <li><b>Validez de la oferta:</b> {f.validez || '—'}</li>
        <li><b>Inicio de obra:</b> {f.inicio || '—'}</li>
        <li><b>Tiempo de ejecución:</b> {f.entrega || '—'}</li>
      </ol>
      {closing.slice(0, -1).map((line, index) => <p key={index}>{line}</p>)}
      <div className="fm-kallpa-sign">{closing.at(-1)}
        <img src={kallpaSignature} alt="Firma del gerente general" />
      </div>
      <footer>
        ARCO IRIS MAQUISERVICIOS E.I.R.L. – RUC: 20502475623<br />
        Contacto: Gianella Vela – costos@arcoiris.com.pe – Cel.: +51 942 762 559<br />
        AV. UNIVERSITARIA # 5416, MZ J LOTE 41, LOS OLIVOS – LIMA
      </footer>
    </>
  );
}

export function FormatPreview({ data, fields: f, full }: Props) {
  const list = data?.partidas ?? [];
  const rows = full ? list : list.slice(0, 3);
  const t = data?.totales;
  const costs: [keyof FormatSource['totales'], string][] = [
    ['subtotal', 'Costo Directo'], ['gastos', 'Gastos Generales'], ['utilidad', 'Utilidad'],
  ];
  if (Number(t?.descuento) > 0) costs.push(['descuento', 'Descuento']);
  costs.push(['total', 'Valor de la Oferta']);
  if (t?.igv) costs.push(['igv', 'I.G.V.']);
  if (t?.total_con_igv) costs.push(['total_con_igv', 'Valor Total de la Oferta']);
  const excludedTax = data?.sin_igv && !t?.igv && !t?.total_con_igv;
  const legend = excludedTax
    ? 'PRECIO A TODO COSTO, NO INCLUYE I.G.V' + (!data.letras && data.moneda ? ' (' + data.moneda + ')' : '')
    : data?.moneda;

  return (
    <div className="fm-canvas is-kallpa">
      <div className="fm-paper">
        <div className="fm-letterhead">
          <img src={kallpaLogo} alt="Arco Iris" />
          <i>COM-FR-001 Cotización rev.0<br />20/04/2026</i>
        </div>
        <h3>COTIZACIÓN N° {f?.cotizacion || data?.codigo || '____ – ____'}</h3>
        <p><b>Fecha:</b> <u>{f?.fecha || '____ / ____ / ______'}</u></p>
        <div className="fm-details">
          <div><b>Cliente</b> {f?.cliente || '______________________'}</div>
          <div><b>RUC</b> {f?.ruc || '—'}</div>
          <div><b>Dirección</b> {f?.direccion || '—'}</div>
          <div><b>Atención</b> {f?.solicitante || '—'}</div>
          <div><b>Asunto</b> {f?.descripcion || '______________________'}</div>
          <div><b>CAIM</b> {data?.codigo || '—'}</div>
        </div>
        {full && <>
          <p>De nuestra consideración,</p>
          <p>Le hacemos llegar nuestra cotización {f?.descripcion.toUpperCase().startsWith('SERVICIO ') ? 'por el' : 'para'} <i>{f?.descripcion || '________'}</i>, según el siguiente detalle:</p>
        </>}
        <strong>ALCANCE:</strong>
        {full ? <KallpaList value={f?.alcance || f?.descripcion} /> : <p>{f?.alcance || f?.descripcion || '—'}</p>}
        <strong>PROPUESTA ECONÓMICA:</strong>
        {full && <p>El presupuesto se contempla a suma alzada, según las siguientes partidas:</p>}
        <table>
          <thead>
            <tr>
              {['ITEM', 'DESCRIPCIÓN', 'UND', 'CANT', 'P UNIT', 'TOTAL'].map(h => <th key={h}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!data &&
              Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="fm-blank">
                  {[0, 1, 2, 3, 4, 5].map(j => (
                    <td key={j}><i /></td>
                  ))}
                </tr>
              ))}
            {rows.map((r, i) => (
              <Fragment key={r.item}>
                {r.agrupador && r.item.split('.')[0] !== rows[i - 1]?.item.split('.')[0] && (
                  <tr className="fm-group">
                    <td>{r.item.split('.')[0]}</td>
                    <td colSpan={5}>{r.agrupador}</td>
                  </tr>
                )}
                <tr>
                  <td>{r.item}</td>
                  <td>{r.descripcion}</td>
                  <td>{r.um}</td>
                  <td>{amount(r.cantidad)}</td>
                  <td>{amount(r.precio)}</td>
                  <td>{amount(r.subtotal)}</td>
                </tr>
              </Fragment>
            ))}
            {list.length > rows.length && (
              <tr>
                <td colSpan={6}>+ {list.length - rows.length} partidas</td>
              </tr>
            )}
            {(full ? costs : costs.slice(-1)).map(([key, title]) => {
              const last = key === costs.at(-1)?.[0];
              const rate = data?.porcentajes?.[key];
              return (
                <tr key={key} className={last ? 'fm-total' : 'fm-cost'}>
                  {full ? <>
                    <td colSpan={2} className={last ? 'fm-kallpa-dark' : ''}>{last && legend}</td>
                    <td colSpan={3}>{title}{rate && ' (' + rate + '%)'}</td>
                  </> : <td colSpan={5}>{title} · {data?.moneda}</td>}
                  <td>{amount(t?.[key])}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {full && data?.letras && <p className="fm-kallpa-dark">{data.letras}</p>}
        {full && excludedTax && <b className="fm-kallpa-tax">Más IGV {data?.porcentajes?.igv || '18'}%</b>}
        {full && f ? <KallpaClosing fields={f} /> :
          <footer>ARCO IRIS MAQUISERVICIOS E.I.R.L. <span>COM-FR-001</span></footer>}
      </div>
    </div>
  );
}
