import { useEffect, useId } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import '@fontsource/anta/400.css';

const radius = 48;
const circumference = 2 * Math.PI * radius;

export function QuoteProgress({ value, smooth = true }: { value: number; smooth?: boolean }) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(value);
  const digits = useTransform(progress, current => String(Math.round(current)));
  const offset = useTransform(progress, [0, 100], [circumference, 0]);

  useEffect(() => {
    if (!smooth || reduceMotion || value <= progress.get()) {
      progress.set(value);
      return;
    }
    const counter = animate(progress, value, { duration: .55, ease: [.22, .65, .28, 1] });
    return () => counter.stop();
  }, [progress, value, reduceMotion, smooth]);

  return (
    <div className="qt-ring" role="progressbar" aria-label="Avance de la carga"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <svg aria-hidden="true" viewBox="0 0 120 120" fill="none" strokeLinecap="round">
        <defs>
          <linearGradient id={`${id}-blue`} x1="18" y1="18" x2="102" y2="102" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0035d8" />
            <stop offset=".46" stopColor="var(--qt-blue)" />
            <stop offset="1" stopColor="#1ca8ff" />
          </linearGradient>
          <linearGradient id={`${id}-sky`} x1="22" y1="96" x2="98" y2="24" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0085ff" />
            <stop offset="1" stopColor="#83d3ff" />
          </linearGradient>
          <filter id={`${id}-electric`} x="-55%" y="-55%" width="210%" height="210%">
            <feTurbulence type="fractalNoise" baseFrequency="0.045 0.28" numOctaves="2" seed="7" result="noise">
              {!reduceMotion && <animate attributeName="seed" values="2;18;7;26;2" dur="0.72s" repeatCount="indefinite" />}
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="4.8"
              xChannelSelector="R" yChannelSelector="B" result="stroke" />
            <feGaussianBlur in="stroke" stdDeviation="2.4" result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="stroke" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={`${id}-glow`} x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="1.7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle className="qt-wheel-center" cx="60" cy="60" r="35" fill="white" />
        <circle cx="60" cy="60" r={radius} stroke={`url(#${id}-blue)`} strokeWidth="1.6" opacity=".28" />
        <motion.circle cx="60" cy="60" r={radius} stroke={`url(#${id}-blue)`}
          strokeWidth="3.1" strokeDasharray={circumference} style={{ strokeDashoffset: offset }}
          transform="rotate(-90 60 60)" filter={`url(#${id}-electric)`} />
        <circle className="qt-wheel-spark" cx="60" cy="60" r={radius} stroke="#76c8ff"
          strokeWidth="3.4" strokeDasharray="18 284" filter={`url(#${id}-electric)`}
          style={{ transformBox: 'view-box', transformOrigin: '60px 60px' }} />
        <circle className="qt-wheel-inner" cx="60" cy="60" r="39.5" stroke={`url(#${id}-sky)`}
          strokeWidth="3.2" strokeDasharray="54 19 10 31 37 97" filter={`url(#${id}-glow)`}
          style={{ transformBox: 'view-box', transformOrigin: '60px 60px' }} />
        <circle className="qt-wheel-outer" cx="60" cy="60" r="54" stroke="var(--qt-blue)"
          strokeWidth="1" strokeDasharray="2 9 16 12 3 15" opacity=".42"
          style={{ transformBox: 'view-box', transformOrigin: '60px 60px' }} />
      </svg>
      <span className="qt-counter"><motion.span>{digits}</motion.span><span>%</span></span>
    </div>
  );
}
