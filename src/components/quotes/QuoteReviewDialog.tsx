import { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { QuoteLine, QuoteReview, QuoteResolution, LineChoice } from '../../quotes';

const labels = {
  keep: 'Conservar ERP',
  replace: 'Reemplazar con archivo',
  append: 'Agregar como nueva',
} as const;

function Line({ title, value, original }: {
  title: string; value: QuoteLine; original?: { quantity: string; unit: string };
}) {
  return <div className="qt-version">
    <h3>{title}</h3>
    <strong>{value.descripcion}</strong>
    <p>{[value.agrupador, value.codigo].filter(Boolean).join(' · ')}</p>
    {original && <p>Metrado original · {original.quantity} {original.unit.toLocaleUpperCase('es-PE')}</p>}
    <b>{value.cantidad} {value.um.toLocaleUpperCase('es-PE')} × S/ {value.precio}</b>
  </div>;
}

export function QuoteReviewDialog({ review, fileName, close, confirm }: {
  review: QuoteReview;
  fileName: string;
  close: () => void;
  confirm: (resolution: QuoteResolution) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [choices, setChoices] = useState<LineChoice[]>(() => review.conflicts.map(() => 'keep'));
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const updates = choices.filter(choice => choice === 'replace').length;
  const added = review.newCount + choices.filter(choice => choice === 'append').length;
  return (
    <dialog className="qt-dialog qt-review" ref={ref} aria-labelledby="qt-review-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="qt-row">
        <h2 id="qt-review-title">Revisar partidas diferentes</h2>
        <button type="button" className="qt-icon" aria-label="Cerrar revisión" onClick={close}><X size={18}/></button>
      </div>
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
              <Line title={`ERP · Partida ${targetIndex + 1}`} value={target} />
              <Line title={`Archivo · Partida ${sourceIndex + 1}${item ? ' · Ítem ' + item : ''}`}
                value={source} original={original} />
            </div>
            <div className="qt-choices">
              {(Object.keys(labels) as LineChoice[]).map(choice => (
                <label key={choice}>
                  <input type="radio" name={`line-${i}`} checked={choices[i] === choice}
                    onChange={() => setChoices(old => old.map((v, index) => index === i ? choice : v))} />
                  {labels[choice]}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div role="status" className="qt-review-totals">
        <span>Coinciden <b>{review.matched}</b></span>
        <span>Nuevas <b>{added}</b></span>
        <span>Reemplazos <b>{updates}</b></span>
      </div>
      <div className="qt-row qt-dialog-actions">
        <button type="button" className="qt-secondary" onClick={close}>Cancelar</button>
        <button type="button" className="qt-primary" onClick={() => confirm({ key: review.key, choices })}>
          Revisar resumen <ArrowRight size={16} />
        </button>
      </div>
    </dialog>
  );
}
