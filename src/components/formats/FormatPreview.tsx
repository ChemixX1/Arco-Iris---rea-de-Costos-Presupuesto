import { Fragment } from 'react';
import type { Fields, FormatSource, Layout } from '../../formats';
import kallpaLogo from './Assets Formato/Arcoiris_Maquiservicios.svg';
import kallpaSignature from './Assets Formato/Firma Gerente General.svg';
import oldPrintLogo from '../../assets/arco-iris-print.jpg';
import newArcoLogo from './Assets Formato/arcoiris-ui.webp';
import managerSignature from './Assets Formato/firma-ui.webp';

interface Props {
  fields?: Fields;
  data?: FormatSource;
  layout: Layout;
  full?: boolean;
  kallpa?: boolean;
}

const amount = (n?: string) =>
  n ? Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) : '—';

function KallpaList({ value }: { value?: string }) {
  const lines = value?.split(/\r?\n/).map(s => s.trim().replace(/^[-–•]\s*/, '')).filter(Boolean);
  return lines?.length ? (
    <ul className="fm-kallpa-list">
      {lines.map((line, index) => <li key={index}>{line}</li>)}
    </ul>
  ) : <p>—</p>;
}

function KallpaClosing({ fields: f }: { fields: Fields }) {
  return (
    <>
      <b className="fm-kallpa-label">Arco Iris Maquiservicios EIRL proporcionará:</b>
      <KallpaList value={f.incluye} />
      <b className="fm-kallpa-label">El cliente proporcionará:</b>
      <KallpaList value={f.aporta} />
      <b className="fm-kallpa-label">Exclusiones:</b>
      <KallpaList value={f.consideraciones} />
      <h4 className="fm-kallpa-dark">Condiciones Comerciales:</h4>
      <ol className="fm-kallpa-conditions">
        <li><b>Forma de Pago:</b> {f.pago || '—'}</li>
        <li><b>Validez de la oferta:</b> {f.validez || '—'}</li>
        <li><b>Inicio de obra:</b> {f.inicio || '—'}</li>
        <li><b>Tiempo de ejecución:</b> {f.entrega || '—'}</li>
      </ol>
      <p>Sin otro particular, quedamos a su disposición.</p>
      <div className="fm-kallpa-sign">Atentamente,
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

export function FormatPreview({ data, fields: f, layout, full, kallpa }: Props) {
  const isGloria = layout === 'gloria';
  const original = layout === 'erp' || isGloria;
  const list = data?.partidas ?? [];
  const rows = full ? list : list.slice(0, kallpa ? 3 : isGloria ? 4 : 5);
  const t = data?.totales;

  if (isGloria) {
    const dsto = t?.descuento ? `S/ ${amount(t.descuento)}` : 'S/ 0.00';
    const oferta = t?.total ? `S/ ${amount(t.total)}` : 'S/ —';
    const igv = t?.igv
      ? `S/ ${amount(t.igv)}`
      : t?.total
        ? `S/ ${amount(String((Number(t.total) * 0.18).toFixed(2)))}`
        : 'S/ —';
    const totalFinal = t?.total_con_igv
      ? `S/ ${amount(t.total_con_igv)}`
      : t?.total
        ? `S/ ${amount(String((Number(t.total) * 1.18).toFixed(2)))}`
        : 'S/ —';

    return (
      <div className="fm-canvas is-erp is-gloria">
        <div className="fm-paper">
          <div className="fm-gloria-top">
            <div className="fm-gloria-logo-box">
              <img src={newArcoLogo} alt="Arco Iris Maquiservicios" draggable={false} />
            </div>
            <div className="fm-gloria-meta">
              <b>LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A.</b>
              <span>ÁREA: -</span>
              <small>SOLICITANTE: {f?.solicitante || '-'}</small>
            </div>
          </div>

          <div className="fm-gloria-section-title">DATOS DEL PROVEEDOR</div>
          <div className="fm-gloria-provider">
            <div className="fm-gloria-prov-rows">
              <div><b>RAZÓN SOCIAL:</b> ARCO IRIS MAQUISERVICIOS E.I.R.L</div>
              <div><b>RUC:</b> 20502475623</div>
              <div><b>DIRECCIÓN:</b> AV. UNIVERSITARIA CDRA. 54 Mz. J Lt. 41.– LOS OLIVOS</div>
              <div><b>REPRESENTANTE:</b> SEGUNDO JUAN TANTALEAN GRANDEZ</div>
              <div><b>FECHA:</b> {f?.fecha || '____.____.______'}</div>
            </div>
            <div className="fm-gloria-sig-box" title="Firma Gerente General">
              <img src={managerSignature} alt="Firma Gerente General" draggable={false} />
            </div>
          </div>

          <div className="fm-gloria-code">N° COTIZACIÓN: {data?.codigo || 'CS-001-______'}</div>

          <table>
            <thead>
              <tr>
                {['ITEM', 'DESCRIPCIÓN', 'UND', 'CANT', 'P UNIT', 'TOTAL'].map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!data &&
                Array.from({ length: 4 }, (_, i) => (
                  <tr key={i} className="fm-blank">
                    {[0, 1, 2, 3, 4, 5].map(j => (
                      <td key={j}><i /></td>
                    ))}
                  </tr>
                ))}
              {rows.map((r, i) => (
                <Fragment key={r.item}>
                  {r.item.split('.')[0] !== rows[i - 1]?.item.split('.')[0] && (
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
            </tbody>
          </table>

          <div className="fm-gloria-closing">
            <div className="fm-gloria-son">
              {data?.letras || 'SON: MONTO FINAL EN LETRAS CON 00/100 SOLES'}
            </div>
            <table className="fm-gloria-totals">
              <tbody>
                <tr><td>Dsto (0.00 %)</td><td>{dsto}</td></tr>
                <tr><td>Valor de la Oferta</td><td>{oferta}</td></tr>
                <tr><td>I.G.V. (18%)</td><td>{igv}</td></tr>
                <tr className="is-final"><td>Valor Total de la Oferta</td><td>{totalFinal}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={'fm-canvas' + (original ? ' is-erp' : kallpa ? ' is-kallpa' : '')}>
      <div className="fm-paper">
        <div className="fm-letterhead">
          <img src={kallpa ? kallpaLogo : oldPrintLogo} alt="Arco Iris" />
          {original ? (
            <>
              <span>Servicios de mantenimiento industrial<br />RUC 20502475623</span>
              <b>COTIZACIÓN<br />{data?.codigo || 'CS-001-______'}</b>
            </>
          ) : (
            <i>COM-FR-001 Cotización rev.0<br />20/04/2026</i>
          )}
        </div>
        {!original && <h3>COTIZACIÓN N° {f?.cotizacion || data?.codigo || '____ – ____'}</h3>}
        <p>{kallpa ? <b>Fecha:</b> : 'Fecha'} <u>{f?.fecha || '____ / ____ / ______'}</u></p>
        <div className="fm-details">
          <div><b>Cliente</b> {f?.cliente || '______________________'}</div>
          {!original && (
            <>
              <div><b>RUC</b> {f?.ruc || '—'}</div>
              <div><b>Dirección</b> {f?.direccion || '—'}</div>
            </>
          )}
          <div><b>Atención</b> {f?.solicitante || '—'}</div>
          <div><b>Asunto</b> {f?.descripcion || '______________________'}</div>
          <div><b>{original ? 'Moneda' : 'CAIM'}</b> {(original ? data?.moneda : data?.codigo) || '—'}</div>
        </div>
        {!original && (
          <>
            {kallpa && full && <>
              <p>De nuestra consideración;</p>
              <p>Le hacemos llegar nuestra cotización {f?.descripcion.toUpperCase().startsWith('SERVICIO ') ? 'por el' : 'para'} <i>{f?.descripcion}</i>, según el siguiente detalle:</p>
            </>}
            <strong>ALCANCE{kallpa && ':'}</strong>
            {kallpa && full ? <KallpaList value={f?.alcance || f?.descripcion} /> : <p>{f?.alcance || f?.descripcion || '—'}</p>}
            <strong>PROPUESTA ECONÓMICA{kallpa && ':'}</strong>
            {kallpa && full && <p>El presupuesto se contempla a suma alzada, según las siguientes partidas:</p>}
          </>
        )}
        <table>
          <thead>
            <tr>
              {(kallpa ? ['ITEM', 'DESCRIPCIÓN', 'UND', 'CANT', 'P UNIT', 'TOTAL'] : ['Ítem', 'Descripción', 'Und', 'Cant', 'P. unit.', 'Total']).map(h => (
                <th key={h}>{h}</th>
              ))}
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
                {r.item.split('.')[0] !== rows[i - 1]?.item.split('.')[0] && (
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
            {full && t && (kallpa ? (
              <>
                <tr className="fm-cost"><td colSpan={2} /><td colSpan={3}>Costo Directo</td><td>{amount(t.subtotal)}</td></tr>
                <tr className="fm-cost"><td colSpan={2} /><td colSpan={3}>Gastos Generales{data?.porcentajes?.gastos && ' (' + data.porcentajes.gastos + '%)'}</td><td>{amount(t.gastos)}</td></tr>
                <tr className="fm-cost"><td colSpan={2} /><td colSpan={3}>Utilidad{data?.porcentajes?.utilidad && ' (' + data.porcentajes.utilidad + ' %)'}</td><td>{amount(t.utilidad)}</td></tr>
                {Number(t.descuento) > 0 && <tr className="fm-cost"><td colSpan={2} /><td colSpan={3}>Descuento{data?.porcentajes?.descuento && ' (' + data.porcentajes.descuento + ' %)'}</td><td>{amount(t.descuento)}</td></tr>}
              </>
            ) : (
              <>
                <tr><td colSpan={5}>Costo directo</td><td>{amount(t.subtotal)}</td></tr>
                <tr><td colSpan={5}>Gastos generales </td><td>{amount(t.gastos)}</td></tr>
                <tr><td colSpan={5}>Utilidad </td><td>{amount(t.utilidad)}</td></tr>
                <tr><td colSpan={5}>Descuento</td><td>{amount(t.descuento)}</td></tr>
              </>
            ))}
            <tr className="fm-total">
              {kallpa && full ? <>
                <td colSpan={2} className="fm-kallpa-dark">{data?.sin_igv ? 'PRECIO A TODO COSTO, NO INCLUYE I.G.V' : data?.moneda}</td>
                <td colSpan={3}>Valor de la Oferta</td>
              </> : <td colSpan={5}>Valor de la oferta · {data?.moneda}</td>}
              <td>{amount(t?.total)}</td>
            </tr>
          </tbody>
        </table>
        {full && kallpa && data?.letras && <p className="fm-kallpa-dark">{data.letras}</p>}
        {full && kallpa && data?.sin_igv && <b className="fm-kallpa-tax">Más IGV 18%</b>}
        {full && f && (original ? (
          <p>{data?.observacion}</p>
        ) : kallpa ? <KallpaClosing fields={f} /> : (
          <>
            <strong>Arco Iris Maquiservicios EIRL proporcionará</strong><p>{f.incluye || '—'}</p>
            <strong>El cliente proporcionará</strong><p>{f.aporta || '—'}</p>
            <strong>Exclusiones</strong><p>{f.consideraciones || '—'}</p>
            <strong>Condiciones comerciales</strong>
            <p>
              Forma de pago · {f.pago || '—'}<br />
              Validez · {f.validez || '—'}<br />
              Inicio · {f.inicio || '—'}<br />
              Ejecución · {f.entrega || '—'}
            </p>
          </>
        ))}
        {!(full && kallpa && f) && <footer>ARCO IRIS MAQUISERVICIOS E.I.R.L. <span>{original ? 'ERP' : 'COM-FR-001'}</span></footer>}
      </div>
    </div>
  );
}
