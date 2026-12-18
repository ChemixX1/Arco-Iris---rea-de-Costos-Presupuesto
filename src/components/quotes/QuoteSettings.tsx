import { useRef, useState, type FormEvent } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { QuoteModalOptions } from '../../quotes';

export const defaults: QuoteModalOptions = {
  rate: '', sheet: '', area: '', service: '', roundRate: false, squareMeters: false,
};

interface SettingsProps {
  options: QuoteModalOptions;
  onSave: (next: QuoteModalOptions) => void;
  disabled: boolean;
}

export function QuoteSettings({ options, onSave, disabled }: SettingsProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(options);
  const count = Object.values(options).filter(Boolean).length;
  const rate = draft.rate.trim().replace(',', '.');
  const validRate = !rate || (/^\d{1,14}(\.\d{1,10})?$/.test(rate) && +rate >= 0.1 && +rate <= 10);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!validRate) return;
    onSave({
      ...draft, rate, roundRate: !!rate && draft.roundRate, sheet: draft.sheet.trim(),
      area: draft.area.trim(), service: draft.service.trim(),
    });
    dialog.current?.close();
  }

  return (
    <>
      <button className="qt-secondary" disabled={disabled} onClick={() => {
        setDraft(options);
        dialog.current?.showModal();
      }}>
        <SlidersHorizontal size={15} /> Opciones {count > 0 && <span className="qt-count">{count}</span>}
      </button>
      <dialog className="qt-dialog" ref={dialog} aria-labelledby="qt-settings-title">
        <form onSubmit={save}>
          <div className="qt-row">
            <h2 id="qt-settings-title">Opciones de revisión</h2>
            <button className="qt-icon" type="button" aria-label="Cerrar opciones" onClick={() => dialog.current?.close()}>
              <X size={19} />
            </button>
          </div>
          <div className="qt-fields">
            <label>Hoja de Excel
              <input placeholder="Automática" value={draft.sheet} maxLength={31}
                onChange={e => setDraft({ ...draft, sheet: e.target.value })} />
            </label>
            <label>Tipo de cambio (S/ por US$)
              <input inputMode="decimal" placeholder="Moneda original" value={draft.rate}
                aria-invalid={!validRate} onChange={e => setDraft({ ...draft, rate: e.target.value })} />
            </label>
            <label>Área
              <input placeholder="Usar la del documento" value={draft.area}
                onChange={e => setDraft({ ...draft, area: e.target.value })} />
            </label>
            <label>Servicio
              <input placeholder="Usar el de cada partida" value={draft.service}
                onChange={e => setDraft({ ...draft, service: e.target.value })} />
            </label>
          </div>
          {!validRate && <p className="qt-warning" role="alert">Ingresa un tipo de cambio entre 0,10 y 10.</p>}
          <label className="qt-check">
            <input type="checkbox" checked={!!rate && draft.roundRate} disabled={!rate}
              onChange={e => setDraft({ ...draft, roundRate: e.target.checked })} />
            Redondear el tipo de cambio a la décima superior
          </label>
          <label className="qt-check">
            <input type="checkbox" checked={draft.squareMeters}
              onChange={e => setDraft({ ...draft, squareMeters: e.target.checked })} />
            Cambiar la unidad M a M² sin modificar metrados
          </label>
          <div className="qt-row qt-dialog-actions">
            <button type="button" className="qt-secondary" onClick={() => setDraft(defaults)}>Restablecer</button>
            <button className="qt-primary" disabled={!validRate}>Aplicar opciones</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
