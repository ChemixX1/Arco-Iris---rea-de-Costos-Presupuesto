import { useId } from 'react';
import { motion } from 'framer-motion';
import { LOGO_VECTOR_DATA } from '../assets/logoVectorData';

interface ArcoIrisLogoProps {
  animated?: boolean;
  variant?: 'default' | 'onDark';
  compact?: boolean;
  className?: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_SWEEP: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ON_DARK_GREY_FILLS = ['#C2CCD6', '#DCE3EC', '#F4F7FA'] as const;

export function ArcoIrisLogo({
  animated = false,
  variant = 'default',
  compact = false,
  className = '',
}: ArcoIrisLogoProps) {
  const uid = useId().replace(/:/g, '');
  const rainbowClipId = `rainbow-clip-${uid}`;
  const sheenGradId = `rainbow-sheen-${uid}`;
  const mainTextColor = variant === 'onDark' ? '#FFFFFF' : '#132035';
  const subTextColor = variant === 'onDark' ? '#F1F5F9' : '#787878';
  const svgViewBox = compact ? '132 86 382 94' : LOGO_VECTOR_DATA.viewBox;

  if (!animated) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={svgViewBox}
        className={className}
        aria-label="Arco Iris Maquiservicios"
        shapeRendering="geometricPrecision"
      >
        <defs>
          <clipPath id={rainbowClipId}>
            <path d={LOGO_VECTOR_DATA.rainbowClipD} />
          </clipPath>
          <linearGradient id={sheenGradId}>
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".5" stopColor="white" stopOpacity=".55" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          {LOGO_VECTOR_DATA.rainbowBands.map((band) => (
            <linearGradient
              key={band.id}
              id={`${band.id}-${uid}`}
              gradientUnits="userSpaceOnUse"
              x1="205"
              y1="138"
              x2="505"
              y2="152"
            >
              {band.stops.map(([offset, color], idx) => (
                <stop key={idx} offset={offset} stopColor={color} />
              ))}
            </linearGradient>
          ))}
        </defs>

        <g>
          {LOGO_VECTOR_DATA.greyBars.map((bar, idx) => (
            <path
              key={bar.id}
              d={bar.d}
              fill={variant === 'onDark' ? ON_DARK_GREY_FILLS[idx] : bar.fill}
            />
          ))}
        </g>

        <g clipPath={`url(#${rainbowClipId})`}>
          {LOGO_VECTOR_DATA.rainbowBands.map((band) => (
            <path key={band.id} d={band.d} fill={`url(#${band.id}-${uid})`} />
          ))}
          <rect className="rainbow-reflection" width="96" y="80" height="100" fill={`url(#${sheenGradId})`} />
        </g>

        {!compact && (
          <>
            <g fill={mainTextColor}>
              {LOGO_VECTOR_DATA.arcoIrisLetters.map((letter, idx) => (
                <path key={idx} d={letter.d} />
              ))}
            </g>

            <g fill={subTextColor}>
              {LOGO_VECTOR_DATA.maquiserviciosLetters.map((letter, idx) => (
                <path key={idx} d={letter.d} />
              ))}
            </g>
          </>
        )}
      </svg>
    );
  }

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={LOGO_VECTOR_DATA.viewBox}
      className={className}
      aria-label="Arco Iris Maquiservicios"
      shapeRendering="geometricPrecision"
      initial={{ scale: 0.965 }}
      animate={{ scale: 1 }}
      transition={{ duration: 2.4, ease: EASE_OUT_EXPO }}
    >
      <defs>
        <clipPath id={rainbowClipId}>
          <path d={LOGO_VECTOR_DATA.rainbowClipD} />
        </clipPath>

        {LOGO_VECTOR_DATA.rainbowBands.map((band) => (
          <linearGradient
            key={band.id}
            id={`${band.id}-${uid}`}
            gradientUnits="userSpaceOnUse"
            x1="205"
            y1="138"
            x2="505"
            y2="152"
          >
            {band.stops.map(([offset, color], idx) => (
              <stop key={idx} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
        ))}

        {/* Brillo especular sutil que recorre internamente el arco iris al trazarse */}
        <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 1. Las 3 barras grises facetadas emergiendo en secuencia */}
      <g>
        {LOGO_VECTOR_DATA.greyBars.map((bar, index) => (
          <motion.path
            key={bar.id}
            d={bar.d}
            fill={variant === 'onDark' ? ON_DARK_GREY_FILLS[index] : bar.fill}
            style={{ transition: 'fill 0.95s cubic-bezier(0.22, 1, 0.36, 1)' }}
            initial={{ opacity: 0, x: -10, y: 12 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{
              delay: 0.18 + index * 0.11,
              duration: 0.54,
              ease: EASE_OUT_EXPO,
            }}
          />
        ))}
      </g>

      {/* 2. El arco iris desplegándose fluidamente a 60fps desde las barras hacia la punta */}
      <motion.g
        style={{ clipPath: 'inset(0% 100% 0% 0%)' }}
        initial={{ clipPath: 'inset(0% 100% 0% 0%)' }}
        animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
        transition={{
          delay: 0.52,
          duration: 1.18,
          ease: EASE_SWEEP,
        }}
      >
        <g clipPath={`url(#${rainbowClipId})`}>
          {LOGO_VECTOR_DATA.rainbowBands.map((band) => (
            <path key={band.id} d={band.d} fill={`url(#${band.id}-${uid})`} />
          ))}

          {/* Reflejo de luz interno contenido estrictamente dentro de la silueta del arco */}
          <motion.rect
            y="84"
            width="75"
            height="80"
            fill={`url(#${sheenGradId})`}
            initial={{ x: 165, opacity: 0.9 }}
            animate={{ x: 520, opacity: 0 }}
            transition={{
              delay: 0.72,
              duration: 1.25,
              ease: 'easeInOut',
            }}
          />
        </g>
      </motion.g>

      {/* 3. Tipografía principal: ARCO IRIS */}
      <g
        fill={mainTextColor}
        style={{ transition: 'fill 0.95s cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        {LOGO_VECTOR_DATA.arcoIrisLetters.map((letter, index) => (
          <motion.path
            key={index}
            d={letter.d}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: 1.08 + index * 0.042,
              duration: 0.62,
              ease: EASE_OUT_EXPO,
            }}
          />
        ))}
      </g>

      {/* 4. Subtítulo corporativo: MAQUISERVICIOS */}
      <g
        fill={subTextColor}
        style={{ transition: 'fill 0.95s cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        {LOGO_VECTOR_DATA.maquiserviciosLetters.map((letter, index) => (
          <motion.path
            key={index}
            d={letter.d}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: 1.56 + index * 0.024,
              duration: 0.52,
              ease: EASE_OUT_EXPO,
            }}
          />
        ))}
      </g>
    </motion.svg>
  );
}
