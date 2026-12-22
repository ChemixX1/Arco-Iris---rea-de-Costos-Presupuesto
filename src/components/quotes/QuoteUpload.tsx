import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import '@fontsource/montserrat-alternates/latin-600.css';
import { QuoteProgress } from './QuoteProgress';

export type UploadPhase = 'sending' | 'verified' | 'simulating';

export function QuoteUpload({phase, onSuccess, onFinish}: {
  phase: UploadPhase; onSuccess: () => void; onFinish: () => void;
}) {
  const reduced = useReducedMotion();
  const current = useRef(0);
  const [percent, setPercent] = useState(0);
  const [success, setSuccess] = useState(false);
  const finish = useEffectEvent(onFinish);
  const revealSuccess = useEffectEvent(() => {
    setSuccess(true);
    if (phase === 'simulating') onSuccess();
  });
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    container.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
  }, [reduced]);

  useEffect(() => {
    // El ERP confirma el resultado sin informar el avance intermedio.
    const waiting = phase === 'sending';
    const duration = waiting ? 12 : phase === 'simulating' ? 2.6 : .4 + (100 - current.current) * .006;
    const animation = animate(current.current, waiting ? 94 : 100, {
      duration: reduced && !waiting ? .25 : duration,
      ease: waiting ? 'circOut' : 'easeInOut',
      onUpdate(value) {
        current.current = value;
        setPercent(Math.floor(value));
      },
    });
    return () => animation.stop();
  }, [phase, reduced]);

  useEffect(() => {
    if (percent !== 100) return;
    const reveal = window.setTimeout(() => revealSuccess(), 270);
    const dismiss = window.setTimeout(() => finish(), 2700);
    return () => {
      clearTimeout(reveal);
      clearTimeout(dismiss);
    };
  }, [percent]);

  return <div ref={container} className="qt-upload" data-success={success}>
    {success
      ? <svg className="qt-upload-check" viewBox="0 0 100 100" aria-hidden="true">
        <path pathLength="1" d="M25 51 42 68 76 33" />
      </svg>
      : <QuoteProgress value={percent} smooth={false} />}
    <div role="status" aria-live="polite">
      {success ? <strong>Subida exitosa</strong> : <>
        Subiendo cotización
        {phase === 'sending' && <small>Progreso estimado</small>}
      </>}
    </div>
  </div>;
}
