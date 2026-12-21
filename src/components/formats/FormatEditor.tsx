import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Expand, Eye, LoaderCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { findFormatPartner } from '../../data/formatPartners';
import type { Fields, FormatCompletion, FormatSource } from '../../formats';
import { FormatPreview } from './FormatPreview';

const labels: Record<keyof Fields, string> = {
  cotizacion: 'N.º de cotización', fecha: 'Fecha', cliente: 'Razón social', ruc: 'RUC',
  direccion: 'Dirección', solicitante: 'Atención', descripcion: 'Asunto', alcance: 'Alcance de la obra',
  incluye: 'Aportes de Arco Iris', aporta: 'Aportes del cliente', consideraciones: 'Exclusiones',
  pago: 'Forma de pago', validez: 'Validez de la oferta', inicio: 'Inicio de obra', entrega: 'Tiempo de ejecución',
  cierre: 'Despedida y firma',
};

const tabs = ['Datos', 'Alcance y aportes', 'Condiciones', 'Vista previa'] as const;
type Tab = typeof tabs[number];
const groups: Record<Exclude<Tab, 'Vista previa'>, (keyof Fields)[]> = {
  Datos: ['cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion'],
  'Alcance y aportes': ['alcance', 'consideraciones', 'incluye', 'aporta'],
  Condiciones: ['pago', 'validez', 'inicio', 'entrega', 'cierre'],
};

export type AssistantState = 'pending' | FormatCompletion['source'];

interface Props {
  data: FormatSource;
  fields: Fields;
  disabled: boolean;
  assistant?: AssistantState;
  edited: boolean;
  change: (next: Fields) => void;
  resetTerms: () => void;
}

export function FormatEditor({ data, fields, disabled, assistant, edited, change, resetTerms }: Props) {
  const [tab, setTab] = useState<Tab>('Datos');
  const id = useId();
  const viewer = useRef<HTMLDialogElement>(null);

  function edit(key: keyof Fields, value: string) {
    if (key === 'cliente') {
      const saved = findFormatPartner(value);
      change({ ...fields, cliente: value, ruc: saved?.ruc || '', direccion: saved?.address || '', solicitante: '' });
    } else change({ ...fields, [key]: value });
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : -1;
    if (next < 0) return;
    event.preventDefault();
    setTab(tabs[next]);
    document.getElementById(id + next)?.focus();
  }

  return (
    <div className="fm-editor">
      <div className="fm-tabs" role="tablist" aria-label="Revisión de la cotización">
        {tabs.map((name, i) => (
          <button type="button" role="tab" key={name} id={id + i} tabIndex={tab === name ? 0 : -1}
            aria-selected={tab === name} aria-controls={id} onClick={() => setTab(name)}
            onKeyDown={e => navigate(e, i)}>
            {name === 'Vista previa' && <Eye size={17} />}{name}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={id} aria-labelledby={id + tabs.indexOf(tab)}>
        {tab === 'Vista previa' ? (
          <section className="fm-preview">
            <button type="button" className="fm-expand" aria-label="Ampliar vista previa" title="Ampliar"
              onClick={() => viewer.current?.showModal()}><Expand size={18} /></button>
            <div className="fm-large fm-reader light-scroll" tabIndex={0} role="region" aria-label="Propuesta completa">
              <FormatPreview data={data} fields={fields} full />
            </div>
            <dialog className="fm-dialog fm-large light-scroll" ref={viewer} aria-label="Revisión de la propuesta">
              <div className="fm-row">
                <h2>{data.codigo}</h2>
                <button type="button" aria-label="Cerrar vista previa" onClick={() => viewer.current?.close()}><X size={20} /></button>
              </div>
              <FormatPreview data={data} fields={fields} full />
            </dialog>
          </section>
        ) : (
          <fieldset disabled={disabled} aria-label={tab}>
            <div className="fm-fields">
              {groups[tab].map(key => {
                const props = {
                  value: fields[key],
                  placeholder: key === 'alcance' ? fields.descripcion : '',
                  title: tab === 'Alcance y aportes' ? 'Escribe una viñeta por línea.'
                    : key === 'cierre' ? 'La última línea se centra sobre la firma.' : undefined,
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => edit(key, e.target.value),
                };
                const wide = key === 'descripcion' || key === 'cierre';
                return (
                  <label key={key} className={wide ? 'wide' : ''}>
                    {labels[key]}
                    {tab !== 'Datos' || wide ? (
                      <textarea {...props} className="fm-terms light-scroll" maxLength={8000} rows={2} />
                    ) : (
                      <input {...props} inputMode={key === 'ruc' ? 'numeric' : 'text'} maxLength={key === 'ruc' ? 11 : 500} />
                    )}
                  </label>
                );
              })}
            </div>
            {tab !== 'Datos' && (
              <div className="fm-gemini">
                <span role="status">
                  {assistant === 'pending' ? <><LoaderCircle className="animate-spin" size={16} /> Completando textos…</>
                    : assistant === 'gemini' ? <><Sparkles size={16} /> Textos de Gemini</> : 'Plantilla local'}
                </span>
                {assistant !== 'pending' && (edited || assistant === 'local') && (
                  <button type="button" className="fm-link" onClick={resetTerms}>
                    <RotateCcw size={14} /> {edited ? 'Restaurar textos' : 'Reintentar con Gemini'}
                  </button>
                )}
              </div>
            )}
          </fieldset>
        )}
      </div>
    </div>
  );
}
