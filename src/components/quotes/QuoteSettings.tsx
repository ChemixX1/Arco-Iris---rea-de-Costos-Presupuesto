import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { QuoteModalOptions, RequiredQuoteOptions } from '../../quotes';
import { useQuoteError } from './QuoteNotices';
import { validRate as isValidRate } from './quoteQueue';

export const defaults: QuoteModalOptions = {
  rate: '', sheet: '', area: '', service: '', subject: '', roundRate: false, squareMeters: true,
};

interface SettingsProps {
  options: QuoteModalOptions;
  required: RequiredQuoteOptions;
  showRate: boolean;
  onClose: () => void;
  onSave: (next: QuoteModalOptions) => void;
}

export function QuoteSettings({ options, required, showRate, onClose, onSave }: SettingsProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const notify = useQuoteError();
  const [draft, setDraft] = useState({
    ...options,
    sheet: required.sheets ? '' : options.sheet,
    service: required.services.length ? '' : options.service,
    area: required.areas ? '' : options.area,
  });
  const rate = draft.rate.trim().replace(',', '.');
  const validRate = !rate || isValidRate(rate);

  const { services, sheets = [], areas = [] } = required;
  const incomplete = (required.needsRate && !rate)
    || (required.needsSubject && !draft.subject.trim())
    || (services.length > 0 && !services.includes(draft.service))
    || (sheets.length > 0 && !sheets.includes(draft.sheet))
    || (areas.length > 0 && !areas.includes(draft.area));
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!validRate) notify('Ingresa un tipo de cambio entre 0,10 y 10.');
  }, [validRate, notify]);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!validRate || incomplete) return;
    onSave({
      ...draft, rate, roundRate: !!rate && draft.roundRate, sheet: draft.sheet.trim(),
      area: draft.area.trim().toUpperCase(), service: draft.service.trim().toUpperCase(),
    });
  }

  return (
    <dialog className="qt-dialog" ref={dialog} onClose={onClose} aria-labelledby="qt-settings-title">
      <form onSubmit={save}>
        <div className="qt-row">
          <h2 id="qt-settings-title">Completar datos de la cotización</h2>
          <button className="qt-icon" type="button" aria-label="Cerrar opciones" onClick={() => dialog.current?.close()}>
            <X size={19} />
          </button>
        </div>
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
              <input required={required.needsSubject} value={draft.subject}
                onChange={e => setDraft({ ...draft, subject: e.target.value })} />
            </label>
          )}
          <label>Hoja de Excel
            {sheets.length ? (
              <select required value={draft.sheet} onChange={e => setDraft({ ...draft, sheet: e.target.value })}>
                <option value="">Selecciona una hoja</option>
                {sheets.map(sheet => <option key={sheet} value={sheet}>{sheet}</option>)}
              </select>
            ) : (
              <input placeholder="Automática" value={draft.sheet} maxLength={31}
                onChange={e => setDraft({ ...draft, sheet: e.target.value })} />
            )}
          </label>
          {showRate && <label>Tipo de cambio (S/ por US$)
            <input inputMode="decimal" required={required.needsRate}
              placeholder={required.needsRate ? 'Obligatorio' : 'Moneda original'} value={draft.rate}
              aria-invalid={!validRate} onChange={e => setDraft({ ...draft, rate: e.target.value })} />
          </label>}
          <label>Área
            {areas.length ? (
              <select required value={draft.area} onChange={e => setDraft({ ...draft, area: e.target.value })}>
                <option value="">Selecciona un área</option>
                {areas.map(area => <option key={area} value={area}>{area}</option>)}
              </select>
            ) : (
              <input placeholder="Usar la del documento" value={draft.area}
                onChange={e => setDraft({ ...draft, area: e.target.value })} />
            )}
          </label>
          <label>Servicio
            {services.length > 0 ? (
              <select required value={draft.service} onChange={e => setDraft({ ...draft, service: e.target.value })}>
                <option value="">Selecciona un servicio</option>
                {services.map(service => <option key={service} value={service}>{service}</option>)}
              </select>
            ) : (
              <input placeholder="Usar el de cada partida" value={draft.service}
                onChange={e => setDraft({ ...draft, service: e.target.value })} />
            )}
          </label>
        </div>
        {showRate && <label className="qt-check">
          <input type="checkbox" checked={!!rate && draft.roundRate} disabled={!rate}
            onChange={e => setDraft({ ...draft, roundRate: e.target.checked })} />
          Redondear el tipo de cambio a la décima superior
        </label>}
        <label className="qt-check">
          <input type="checkbox" checked={draft.squareMeters}
            onChange={e => setDraft({ ...draft, squareMeters: e.target.checked })} />
          Usar M2 para M incluso si el ERP admite ambas unidades
        </label>
        <div className="qt-row qt-dialog-actions">
          <button type="button" className="qt-secondary" onClick={() => setDraft(defaults)}>Restablecer</button>
          <button className="qt-primary" disabled={!validRate || incomplete}>
            Continuar
          </button>
        </div>
      </form>
    </dialog>
  );
}
