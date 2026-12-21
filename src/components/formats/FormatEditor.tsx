import { LoaderCircle, Sparkles } from 'lucide-react';
import { findFormatPartner } from '../../data/formatPartners';
import type { Fields, FormatCompletion } from '../../formats';

const labels: Record<keyof Fields, string> = {
  cotizacion: 'N.º de cotización', fecha: 'Fecha', cliente: 'Razón social', ruc: 'RUC del cliente',
  direccion: 'Dirección', solicitante: 'Atención', descripcion: 'Asunto', alcance: 'Alcance de la obra',
  incluye: 'Arco Iris Maquiservicios EIRL proporcionará', aporta: 'El cliente proporcionará', consideraciones: 'Exclusiones',
  pago: 'Forma de pago', validez: 'Validez de la oferta', inicio: 'Inicio de obra', entrega: 'Tiempo de ejecución',
  cierre: 'Despedida y firma',
};

const groups: { title: string; keys: (keyof Fields)[] }[] = [
  { title: 'Datos de la cotización', keys: ['cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion'] },
  { title: 'Alcance y aportes', keys: ['alcance', 'consideraciones', 'incluye', 'aporta'] },
  { title: 'Condiciones comerciales', keys: ['pago', 'validez', 'inicio', 'entrega', 'cierre'] },
];

export type AssistantState = 'pending' | FormatCompletion['source'];

interface Props {
  fields: Fields;
  disabled: boolean;
  assistant?: AssistantState;
  edited: boolean;
  change: (next: Fields) => void;
  resetTerms: () => void;
}

export function FormatEditor({ fields, disabled, assistant, edited, change, resetTerms }: Props) {
  function edit(key: keyof Fields, value: string) {
    if (key === 'cliente') {
      const saved = findFormatPartner(value);
      change({ ...fields, cliente: value, ruc: saved?.ruc || '', direccion: saved?.address || '', solicitante: '' });
    } else change({ ...fields, [key]: value });
  }

  return (
    <fieldset className="fm-card fm-editor" disabled={disabled} aria-label="Textos de la cotización">
      <div className="fm-gemini">
        {assistant === 'pending' ? <LoaderCircle className="animate-spin" size={19} /> : <Sparkles size={19} />}
        <div role="status">
          <b>{assistant === 'pending' ? 'Gemini está completando los textos…'
            : assistant === 'gemini' ? 'Textos verificados con Gemini' : 'Textos del modelo local'}</b>
          <p>{assistant === 'local' ? 'Puedes editar los textos y generar los archivos sin conexión a Gemini.'
            : 'Solo se envían los textos del modelo. Puedes editarlos mientras esperas.'}</p>
        </div>
        {assistant !== 'pending' && (edited || assistant === 'local') && (
          <button type="button" className="fm-link" onClick={resetTerms}>
            {edited ? 'Restaurar textos' : 'Reintentar con Gemini'}
          </button>
        )}
      </div>
      {groups.map(({ title, keys }, index) => (
        <section key={title}>
          <h2>{title}</h2>
          {index === 1 && <p className="fm-note">Usa una línea por viñeta. Si dejas el alcance vacío, se usará el asunto.</p>}
          <div className="fm-fields">
            {keys.map(key => {
              const props = {
                value: fields[key],
                placeholder: key === 'alcance' ? fields.descripcion : 'Completar',
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => edit(key, e.target.value),
              };
              const wide = key === 'descripcion' || key === 'cierre';
              return (
                <label key={key} className={wide ? 'wide' : ''}>
                  {labels[key]}
                  {index !== 0 || wide ? (
                    <textarea {...props} className="fm-terms" maxLength={8000} rows={2} />
                  ) : (
                    <input {...props} inputMode={key === 'ruc' ? 'numeric' : 'text'} maxLength={key === 'ruc' ? 11 : 500} />
                  )}
                </label>
              );
            })}
          </div>
        </section>
      ))}
      <p className="fm-note">La última línea de la despedida se centra sobre la firma.</p>
    </fieldset>
  );
}
