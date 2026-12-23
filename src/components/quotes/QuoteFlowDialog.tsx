import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, FileUp, X } from 'lucide-react';
import { findPartner } from '../../data/partners';
import { getCompanyLogo } from '../formats/companyLogos';
import type {
  LineChoice, QuoteLine, QuoteModalOptions, QuotePreview, QuoteResolution, QuoteReview, Rates, RequiredQuoteOptions,
} from '../../quotes';
import { useQuoteError } from './QuoteNotices';
import { validRate as isValidRate } from './quoteQueue';
import { defaults } from './QuoteSettings';

function amount(value: string) {
  const [whole, fraction = ''] = String(value).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + fraction.padEnd(2, '0');
}

const money = (value: string) => 'S/ ' + amount(value);
const unit = (value: string) => value.toLocaleUpperCase('es-PE');

const reviewLabels = {
  keep: 'Conservar ERP',
  replace: 'Reemplazar con archivo',
  append: 'Agregar como nueva',
} as const;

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
                  <td>{line.description}</td><td>{line.sourceQuantity} {unit(line.sourceUnit)}</td>
                  <td>{line.quantity} {unit(line.unit)}</td><td>{money(line.price)}</td>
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
                  <td>{line.description}</td><td>{line.sourceQuantity} {unit(line.sourceUnit)}</td>
                  <td>{amount(line.priceUsd)}</td><td>{line.quantity} {unit(line.unit)}</td>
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

function ReviewLine({ title, value, original }: {
  title: string; value: QuoteLine; original?: { quantity: string; unit: string };
}) {
  return <div className="qt-version">
    <h3>{title}</h3>
    <strong>{value.descripcion}</strong>
    <p>{[value.agrupador, value.codigo].filter(Boolean).join(' · ')}</p>
    {original && <p>Metrado original · {original.quantity} {unit(original.unit)}</p>}
    <b>{value.cantidad} {unit(value.um)} × S/ {value.precio}</b>
  </div>;
}

interface FlowProps {
  fileName: string;
  inDollars: boolean;
  settings: QuoteModalOptions;
  required?: RequiredQuoteOptions;
  review?: QuoteReview;
  preview?: QuotePreview;
  busy?: boolean;
  close: () => void;
  saveSettings: (next: QuoteModalOptions) => void;
  confirmReview: (resolution: QuoteResolution) => void;
  send: (rates: Rates) => void;
}

export function QuoteFlowDialog({
  fileName, inDollars, settings, required, review, preview, busy, close, saveSettings, confirmReview, send,
}: FlowProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const notify = useQuoteError();
  const [draft, setDraft] = useState(() => ({
    ...settings,
    sheet: required?.sheets ? '' : settings.sheet,
    service: required?.services.length ? '' : settings.service,
    area: required?.areas ? '' : settings.area,
  }));
  const [choices, setChoices] = useState<LineChoice[]>(() => review?.conflicts.map(() => 'keep') ?? []);
  const different = !!preview && preview.erpRates.some((value, index) => value !== preview.fileRates[index]);
  const [rates, setRates] = useState<Rates | null>(preview ? (different ? null : 'erp') : null);
  const rate = draft.rate.trim().replace(',', '.');
  const validRate = !rate || isValidRate(rate);
  const services = required?.services ?? [];
  const sheets = required?.sheets ?? [];
  const areas = required?.areas ?? [];
  const incomplete = !!required && (
    (required.needsRate && !rate)
    || (required.needsSubject && !draft.subject.trim())
    || (services.length > 0 && !services.includes(draft.service))
    || (sheets.length > 0 && !sheets.includes(draft.sheet))
    || (areas.length > 0 && !areas.includes(draft.area))
  );
  const step = preview ? 'confirmar' : review ? 'revisar' : 'datos';

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  useEffect(() => {
    setChoices(review?.conflicts.map(() => 'keep') ?? []);
  }, [review]);

  useEffect(() => {
    if (!preview) return;
    const differs = preview.erpRates.some((value, index) => value !== preview.fileRates[index]);
    setRates(differs ? null : 'erp');
  }, [preview]);

  useEffect(() => {
    if (step === 'datos' && !validRate) notify('Ingresa un tipo de cambio entre 0,10 y 10.');
  }, [step, validRate, notify]);

  function submitSettings(event: FormEvent) {
    event.preventDefault();
    if (!validRate || incomplete || busy) return;
    saveSettings({
      ...draft, rate, roundRate: !!rate && draft.roundRate, sheet: draft.sheet.trim(),
      area: draft.area.trim().toUpperCase(), service: draft.service.trim().toUpperCase(),
    });
  }

  const code = preview?.code.trim() ?? review?.code.trim() ?? '';
  const title = /^\d{1,6}$/.test(code) ? 'CS-001-' + code.padStart(6, '0') : code || 'Preparar envío';
  const changed = preview ? preview.count - preview.previous : 0;
  const added = preview ? changed - preview.updated : 0;
  const slug = preview ? findPartner(preview.client)?.slug : undefined;
  const logo = slug && getCompanyLogo(slug);
  const initials = preview?.client.trim().split(/\s+/).filter(word => word.length > 2)
    .slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const updates = choices.filter(choice => choice === 'replace').length;
  const reviewAdded = (review?.newCount ?? 0) + choices.filter(choice => choice === 'append').length;

  return (
    <dialog
      ref={dialog}
      className={`qt-dialog qt-confirm${step === 'revisar' ? ' qt-review' : ''}`}
      aria-labelledby="qt-dest"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    >
      <div className="qt-confirm-heading">
        <h2 id="qt-dest">{step === 'datos' ? 'Completar datos de la cotización' : step === 'revisar' ? 'Revisar partidas diferentes' : title}</h2>
        <button className="qt-icon" type="button" aria-label="Cerrar" disabled={busy} onClick={close}><X size={18}/></button>
      </div>

      {step === 'datos' && required && (
        <form onSubmit={submitSettings}>
          <p className="qt-requirements">
            {required.needsRate && 'Indica el tipo de cambio para convertir los precios en dólares a soles. '}
            {services.length > 0 && 'Elige un servicio del ERP para las partidas sin un código reconocido. '}
            {sheets.length > 0 && 'Selecciona la hoja de Excel que contiene las partidas.'}
            {areas.length > 0 && 'Elige el área que recibirá la cotización. '}
            {required.needsSubject && 'Escribe la descripción de la obra que falta en el archivo.'}
          </p>
          <div className="qt-fields">
            {(required.needsSubject || draft.subject) && (
              <label style={{ gridColumn: '1 / -1' }}>Descripción de la obra
                <input required={required.needsSubject} value={draft.subject} disabled={busy}
                  onChange={e => setDraft({ ...draft, subject: e.target.value })} />
              </label>
            )}
            <label>Hoja de Excel
              {sheets.length ? (
                <select required value={draft.sheet} disabled={busy} onChange={e => setDraft({ ...draft, sheet: e.target.value })}>
                  <option value="">Selecciona una hoja</option>
                  {sheets.map(sheet => <option key={sheet} value={sheet}>{sheet}</option>)}
                </select>
              ) : (
                <input placeholder="Automática" value={draft.sheet} maxLength={31} disabled={busy}
                  onChange={e => setDraft({ ...draft, sheet: e.target.value })} />
              )}
            </label>
            <label>Área
              {areas.length ? (
                <select required value={draft.area} disabled={busy} onChange={e => setDraft({ ...draft, area: e.target.value })}>
                  <option value="">Selecciona un área</option>
                  {areas.map(area => <option key={area} value={area}>{area}</option>)}
                </select>
              ) : (
                <input placeholder="Usar la del documento" value={draft.area} disabled={busy}
                  onChange={e => setDraft({ ...draft, area: e.target.value })} />
              )}
            </label>
            <label>Servicio
              {services.length > 0 ? (
                <select required value={draft.service} disabled={busy} onChange={e => setDraft({ ...draft, service: e.target.value })}>
                  <option value="">Selecciona un servicio</option>
                  {services.map(service => <option key={service} value={service}>{service}</option>)}
                </select>
              ) : (
                <input placeholder="Usar el de cada partida" value={draft.service} disabled={busy}
                  onChange={e => setDraft({ ...draft, service: e.target.value })} />
              )}
            </label>
          </div>
          <label className="qt-check">
            <input type="checkbox" checked={draft.squareMeters} disabled={busy}
              onChange={e => setDraft({ ...draft, squareMeters: e.target.checked })} />
            Usar M2 para M incluso si el ERP admite ambas unidades
          </label>
          <div className="qt-row qt-dialog-actions">
            <button type="button" className="qt-secondary" disabled={busy} onClick={() => setDraft(defaults)}>Restablecer</button>
            <button className="qt-primary" disabled={!validRate || incomplete || busy}>
              {busy ? 'Preparando…' : 'Continuar'}
            </button>
          </div>
        </form>
      )}

      {step === 'revisar' && review && (
        <>
          <p className="qt-review-source">{review.code} · {review.client}</p>
          <p className="qt-review-file">{fileName}</p>
          {review.conversionRate && <p className="qt-conversion">Precios en soles · US$ 1 = S/ {review.conversionRate}</p>}
          <p className="qt-review-hint">
            Las partidas que coinciden se conservan. Elige qué hacer con cada diferencia.
            {review.extraCount > 0 && ' Se mantienen también las partidas adicionales del ERP.'}
          </p>
          <div className="qt-review-list light-scroll">
            {review.conflicts.map(({ sourceIndex, targetIndex, source, target, item, original }, i) => (
              <fieldset key={sourceIndex} className="qt-comparison" aria-label={`Partida ${targetIndex + 1}`}>
                <div className="qt-versions">
                  <ReviewLine title={`ERP · Partida ${targetIndex + 1}`} value={target} />
                  <ReviewLine title={`Archivo · Partida ${sourceIndex + 1}${item ? ' · Ítem ' + item : ''}`}
                    value={source} original={original} />
                </div>
                <div className="qt-choices">
                  {(Object.keys(reviewLabels) as LineChoice[]).map(choice => (
                    <label key={choice}>
                      <input type="radio" name={`line-${i}`} checked={choices[i] === choice} disabled={busy}
                        onChange={() => setChoices(old => old.map((value, index) => index === i ? choice : value))} />
                      {reviewLabels[choice]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div role="status" className="qt-review-totals">
            <span>Coinciden <b>{review.matched}</b></span>
            <span>Nuevas <b>{reviewAdded}</b></span>
            <span>Reemplazos <b>{updates}</b></span>
          </div>
          <div className="qt-row qt-dialog-actions">
            <button type="button" className="qt-secondary" disabled={busy} onClick={close}>Cancelar</button>
            <button type="button" className="qt-primary" disabled={busy}
              onClick={() => confirmReview({ key: review.key, choices })}>
              {busy ? 'Preparando…' : 'Continuar'} <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {step === 'confirmar' && preview && (
        <>
          <div className="qt-summary">
            <div className="qt-client-logo" aria-hidden="true">
              {logo ? <img src={logo} alt="" /> : initials || preview.client.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <strong>{preview.client}</strong>
              <p><b>{preview.subject}</b></p>
            </div>
          </div>
          <UnitChanges data={preview} />
          {inDollars && <Conversion data={preview} />}
          {preview.kept > 0 && <p className="qt-conversion">Diferencias en las que se conserva el ERP · {preview.kept}</p>}
          <div className={preview.updated ? 'qt-figures qt-with-updates' : 'qt-figures'}>
            <div>Sin cambios<b>{preview.previous}</b></div>
            {preview.updated > 0 && <div>Reemplazos<b>{preview.updated}</b></div>}
            <div>Nuevas<b>{added}</b></div>
            <div>Total de partidas<b>{preview.count}</b></div>
          </div>
          {different && changed > 0 ? <fieldset className="qt-rates">
            <legend>Importes sin IGV</legend>
            {(['erp', 'file'] as const).map(id => {
              const [gg, utilidad, dcto] = id === 'erp' ? preview.erpRates : preview.fileRates;
              return <label key={id}>
                <input type="radio" name="rates" checked={rates === id} disabled={busy} onChange={() => setRates(id)} />
                <b>{id === 'erp' ? 'ERP' : 'Archivo'}</b>
                <small>Gastos {gg} % - Utilidad {utilidad} % - Dcto. {dcto} %</small>
                <strong>{money(id === 'erp' ? preview.erpTotal : preview.fileTotal)}</strong>
              </label>;
            })}
          </fieldset> : <div className="qt-row"><span>Total sin IGV</span><strong>{money(preview.erpTotal)}</strong></div>}
          <div className="qt-row qt-dialog-actions">
            {!changed && <button className="qt-secondary" disabled={busy} onClick={close}>Cerrar</button>}
            {changed > 0 ? <button className="qt-primary" disabled={!rates || busy} onClick={() => rates && send(rates)}>
              Subir al ERP
              <FileUp size={20}/>
            </button> : <strong>{preview.kept ? 'Sin cambios para enviar' : 'Ya registrada'}</strong>}
          </div>
        </>
      )}
    </dialog>
  );
}
