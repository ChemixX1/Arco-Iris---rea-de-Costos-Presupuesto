import { useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import { LOGO_VECTOR_DATA } from '../assets/logoVectorData';

interface ArcoIrisLogoProps {
  animated?: boolean;
  sidebarAnimated?: boolean;
  variant?: 'default' | 'onDark';
  compact?: boolean;
  className?: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_SWEEP: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ON_DARK_GREY_FILLS = ['#B8C2CC', '#D6DEE8', '#F3F6FA'] as const;

export function ArcoIrisLogo({
  animated = false,
  sidebarAnimated = false,
  variant = 'default',
  compact = false,
  className = '',
}: ArcoIrisLogoProps) {
  const uid = useId().replace(/:/g, '');
  const rainbowClipId = `rainbow-clip-${uid}`;
  const sheenGradId = `rainbow-sheen-${uid}`;
  const mainTextColor = variant === 'onDark' ? '#FFFFFF' : '#132035';
  const subTextColor = variant === 'onDark' ? '#CBD5E1' : '#787878';
  const svgViewBox = compact ? '132 86 382 94' : LOGO_VECTOR_DATA.viewBox;

  // Ciclo cinético periódico limpio (sin luces ni brillos artificiales) para el logo del panel lateral
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (!sidebarAnimated) return;
    const timer = window.setInterval(() => {
      setCycle(c => c + 1);
    }, 6400);
    return () => window.clearInterval(timer);
  }, [sidebarAnimated]);

  if (sidebarAnimated) {
    return (
      <motion.svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={svgViewBox}
        className={className}
        aria-label="Arco Iris Maquiservicios"
        shapeRendering="geometricPrecision"
        whileHover="hover"
        initial="rest"
        animate="rest"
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
        </defs>

        {/* 1. Bloques geométricos escalonados con pulso arquitectónico nítido */}
        <g key={`bars-${cycle}`}>
          {LOGO_VECTOR_DATA.greyBars.map((bar, idx) => (
            <motion.path
              key={bar.id}
              d={bar.d}
              fill={variant === 'onDark' ? ON_DARK_GREY_FILLS[idx] : bar.fill}
              initial={{ opacity: 0, x: -12, y: 10 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              variants={{
                hover: {
                  y: -2.5 - idx * 1.2,
                  transition: { type: 'spring', stiffness: 420, damping: 20, delay: idx * 0.04 },
                },
              }}
              transition={{
                delay: idx * 0.09,
                duration: 0.55,
                ease: EASE_OUT_EXPO,
              }}
            />
          ))}
        </g>

        {/* 2. Trazado fluido por franjas cromáticas independientes sin barras de luz artificial */}
        <g key={`arc-${cycle}`} clipPath={`url(#${rainbowClipId})`}>
          {LOGO_VECTOR_DATA.rainbowBands.map((band, idx) => (
            <motion.path
              key={band.id}
              d={band.d}
              fill={`url(#${band.id}-${uid})`}
              initial={{ clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.4 }}
              animate={{ clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }}
              variants={{
                hover: {
                  y: (idx - 3) * 0.65,
                  transition: { type: 'spring', stiffness: 360, damping: 22, delay: idx * 0.02 },
                },
              }}
              transition={{
                delay: 0.16 + idx * 0.055,
                duration: 0.92,
                ease: EASE_SWEEP,
              }}
            />
          ))}
        </g>

        {/* 3. Tipografía cinética escalonada cuando el panel está desplegado */}
        {!compact && (
          <>
            <g key={`title-${cycle}`} fill={mainTextColor}>
              {LOGO_VECTOR_DATA.arcoIrisLetters.map((letter, idx) => (
                <motion.path
                  key={idx}
                  d={letter.d}
                  initial={{ opacity: 0, y: 9 }}
                  animate={{ opacity: 1, y: 0 }}
                  variants={{
                    hover: {
                      y: -1.8,
                      transition: { type: 'spring', stiffness: 440, damping: 24, delay: idx * 0.018 },
                    },
                  }}
                  transition={{
                    delay: 0.44 + idx * 0.034,
                    duration: 0.5,
                    ease: EASE_OUT_EXPO,
                  }}
                />
              ))}
            </g>

            <g key={`sub-${cycle}`} fill={subTextColor}>
              {LOGO_VECTOR_DATA.maquiserviciosLetters.map((letter, idx) => (
                <motion.path
                  key={idx}
                  d={letter.d}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 0.92, y: 0 }}
                  transition={{
                    delay: 0.72 + idx * 0.018,
                    duration: 0.42,
                    ease: EASE_OUT_EXPO,
                  }}
                />
              ))}
            </g>
          </>
        )}
      </motion.svg>
    );
  }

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
      transition={{ duration: 2.85, ease: 'easeInOut' }}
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

        {/* Brillo especular sutil que recorre internamente el arco iris al trazarse en la Intro */}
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
              delay: 0.18 + index * 0.13,
              duration: 0.74,
              ease: 'easeInOut',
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
          duration: 1.58,
          ease: [0.35, 0.05, 0.3, 1],
        }}
      >
        <g clipPath={`url(#${rainbowClipId})`}>
          {LOGO_VECTOR_DATA.rainbowBands.map((band) => (
            <path key={band.id} d={band.d} fill={`url(#${band.id}-${uid})`} />
          ))}

          <motion.rect
            y="84"
            width="75"
            height="80"
            fill={`url(#${sheenGradId})`}
            initial={{ x: 165, opacity: 0.9 }}
            animate={{ x: 520, opacity: 0 }}
            transition={{
              delay: 0.76,
              duration: 1.62,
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
              delay: 1.16 + index * 0.05,
              duration: 0.8,
              ease: 'easeInOut',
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
              delay: 1.72 + index * 0.031,
              duration: 0.74,
              ease: 'easeInOut',
            }}
          />
        ))}
      </g>
    </motion.svg>
  );
}
