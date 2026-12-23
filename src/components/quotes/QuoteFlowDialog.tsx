import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { QuoteModalOptions, RequiredQuoteOptions } from '../../quotes';
import { useQuoteError } from './QuoteNotices';
import { validRate as isValidRate } from './quoteQueue';
import { defaults } from './QuoteSettings';

interface FlowProps {
  settings: QuoteModalOptions;
  required: RequiredQuoteOptions;
  busy?: boolean;
  close: () => void;
  saveSettings: (next: QuoteModalOptions) => void;
}

export function QuoteFlowDialog({
  settings, required, busy, close, saveSettings,
}: FlowProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const notify = useQuoteError();
  const [draft, setDraft] = useState(() => ({
    ...settings,
    sheet: required.sheets ? '' : settings.sheet,
    service: required.services.length ? '' : settings.service,
    area: required.areas ? '' : settings.area,
  }));
  const rate = draft.rate.trim().replace(',', '.');
  const validRate = !rate || isValidRate(rate);
  const services = required.services ?? [];
  const sheets = required.sheets ?? [];
  const areas = required.areas ?? [];
  const incomplete = (
    (required.needsRate && !rate)
    || (required.needsSubject && !draft.subject.trim())
    || (services.length > 0 && !services.includes(draft.service))
    || (sheets.length > 0 && !sheets.includes(draft.sheet))
    || (areas.length > 0 && !areas.includes(draft.area))
  );

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  useEffect(() => {
    if (!validRate) notify('Ingresa un tipo de cambio entre 0,10 y 10.');
  }, [validRate, notify]);

  function submitSettings(event: FormEvent) {
    event.preventDefault();
    if (!validRate || incomplete || busy) return;
    saveSettings({
      ...draft, rate, roundRate: !!rate && draft.roundRate, sheet: draft.sheet.trim(),
      area: draft.area.trim().toUpperCase(), service: draft.service.trim().toUpperCase(),
    });
  }

  return (
    <dialog
      ref={dialog}
      className="qt-dialog qt-confirm"
      aria-labelledby="qt-dest"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    >
      <div className="qt-confirm-heading">
        <h2 id="qt-dest">Completar datos de la cotización</h2>
        <button className="qt-icon" type="button" aria-label="Cerrar" disabled={busy} onClick={close}><X size={18}/></button>
      </div>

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
    </dialog>
  );
}

export function QuoteCompleteDialog({ close, choose }: {
  close: () => void;
  choose: (choice: 'replace' | 'keep') => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="qt-dialog qt-complete"
      aria-label="Completar cotización"
      onCancel={event => { event.preventDefault(); close(); }}
    >
      <button className="qt-icon qt-complete-close" type="button" aria-label="Cerrar" onClick={close}>
        <X size={18}/>
      </button>
      <div className="qt-complete-actions">
        <button type="button" className="qt-primary" onClick={() => choose('replace')}>Reemplazar todo</button>
        <button type="button" className="qt-keep" onClick={() => choose('keep')}>Completar los que falta</button>
      </div>
    </dialog>
  );
}
