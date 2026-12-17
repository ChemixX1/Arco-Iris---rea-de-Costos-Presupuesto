import React from 'react';

export type IllustrationKey =
  | 'machinery'
  | 'fuel'
  | 'concrete'
  | 'steel'
  | 'payroll'
  | 'logistics'
  | 'valuation'
  | 'equipment';

interface IllustrationProps {
  kind: IllustrationKey;
  className?: string;
}

/**
 * Ilustraciones vectoriales con acabado volumétrico 3D cálido y colorido
 * diseñadas para resaltar sobre superficies oscuras (#252629 / #37383C).
 */
export const DashboardIllustration: React.FC<IllustrationProps> = ({
  kind,
  className = 'h-12 w-12',
}) => {
  switch (kind) {
    case 'machinery':
      // Excavadora / Maquinaria pesada en tonos ámbar-dorado 3D
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <radialGradient id="mach-glow" cx="50%" cy="65%" r="45%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mach-body" x1="16" y1="22" x2="58" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="mach-arm" x1="42" y1="14" x2="70" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
            <linearGradient id="mach-track" x1="14" y1="52" x2="56" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#52525B" />
              <stop offset="100%" stopColor="#18181B" />
            </linearGradient>
            <linearGradient id="mach-glass" x1="24" y1="26" x2="40" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <ellipse cx="40" cy="64" rx="26" ry="7" fill="url(#mach-glow)" />
          {/* Brazo hidráulico */}
          <path
            d="M44 36L57 19L68 31L63 36L56 28L48 41Z"
            fill="url(#mach-arm)"
          />
          {/* Cucharón */}
          <path
            d="M61 34L71 33C72 40 68 46 61 47L57 41L61 34Z"
            fill="#EA580C"
          />
          {/* Cabina 3D */}
          <rect x="16" y="32" width="34" height="20" rx="6" fill="url(#mach-body)" />
          <path
            d="M22 25C22 22.8 23.8 21 26 21H39C41.5 21 43.6 22.8 44 25.3L46 36H22V25Z"
            fill="url(#mach-body)"
          />
          <path d="M25 24.5H38.5L40.5 33.5H25V24.5Z" rx="2" fill="url(#mach-glass)" />
          {/* Brillo superior */}
          <rect x="19" y="34" width="16" height="3" rx="1.5" fill="#FEF08A" opacity="0.7" />
          {/* Oruga */}
          <rect x="13" y="50" width="42" height="13" rx="6.5" fill="url(#mach-track)" />
          <circle cx="21" cy="56.5" r="3.6" fill="#F59E0B" />
          <circle cx="34" cy="56.5" r="3.6" fill="#F59E0B" />
          <circle cx="47" cy="56.5" r="3.6" fill="#F59E0B" />
        </svg>
      );

    case 'concrete':
      // Trompo / Mezcladora y bloque estructural en tonos naranja-coral, crema y oro
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="conc-drum" x1="18" y1="16" x2="62" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="48%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#9A3412" />
            </linearGradient>
            <linearGradient id="conc-band" x1="22" y1="26" x2="58" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id="conc-base" x1="16" y1="54" x2="64" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#71717A" />
              <stop offset="100%" stopColor="#27272A" />
            </linearGradient>
          </defs>
          <ellipse cx="40" cy="64" rx="24" ry="6" fill="#EA580C" opacity="0.24" />
          {/* Tambor inclinado */}
          <g transform="rotate(-18 40 38)">
            <ellipse cx="40" cy="38" rx="22" ry="16" fill="url(#conc-drum)" />
            <rect x="35" y="22" width="8" height="32" rx="3" fill="url(#conc-band)" />
            <ellipse cx="59" cy="38" rx="4.5" ry="9" fill="#431407" />
            <ellipse cx="32" cy="31" rx="9" ry="3.2" fill="#FFEDD5" opacity="0.55" />
          </g>
          {/* Base soporte */}
          <path d="M22 46L27 57H53L58 43" stroke="#A1A1AA" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="17" y="55" width="46" height="8" rx="4" fill="url(#conc-base)" />
          <circle cx="26" cy="61" r="5" fill="#18181B" stroke="#F97316" strokeWidth="2.4" />
          <circle cx="54" cy="61" r="5" fill="#18181B" stroke="#F97316" strokeWidth="2.4" />
        </svg>
      );

    case 'steel':
      // Vigas de acero estructural & casco dorado-coral 3D
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="st-beam" x1="12" y1="36" x2="66" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="50%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id="st-helmet" x1="24" y1="14" x2="58" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="50%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          <ellipse cx="40" cy="64" rx="25" ry="6" fill="#E11D48" opacity="0.22" />
          {/* Vigas metálicas inferiores */}
          <rect x="14" y="45" width="52" height="9" rx="4" fill="url(#st-beam)" />
          <rect x="18" y="53" width="44" height="8" rx="4" fill="#475569" />
          <circle cx="24" cy="49.5" r="2" fill="#F8FAFC" />
          <circle cx="40" cy="49.5" r="2" fill="#F8FAFC" />
          <circle cx="56" cy="49.5" r="2" fill="#F8FAFC" />
          {/* Casco de ingeniería 3D arriba */}
          <path
            d="M22 39C22 27.95 30.06 19 40 19C49.94 19 58 27.95 58 39H22Z"
            fill="url(#st-helmet)"
          />
          <rect x="37" y="16" width="6" height="22" rx="3" fill="#FDA4AF" opacity="0.85" />
          <rect x="18" y="37" width="44" height="6" rx="3" fill="#F43F5E" />
          <ellipse cx="32" cy="27" rx="5" ry="2.5" transform="rotate(-25 32 27)" fill="#FFE4E6" opacity="0.7" />
        </svg>
      );

    case 'fuel':
      // Cilindro de combustible / energía 3D rojo-coral y ámbar
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="fuel-cyl" x1="20" y1="16" x2="60" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF7A59" />
              <stop offset="50%" stopColor="#E03E36" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="fuel-drop" x1="34" y1="30" x2="46" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <rect x="22" y="16" width="36" height="48" rx="8" fill="url(#fuel-cyl)" />
          <rect x="19" y="25" width="42" height="5" rx="2.5" fill="#FCA5A5" opacity="0.45" />
          <rect x="19" y="50" width="42" height="5" rx="2.5" fill="#450A0A" opacity="0.55" />
          <ellipse cx="40" cy="17" rx="16" ry="4" fill="#FCA5A5" opacity="0.7" />
          {/* Gota energética dorada */}
          <path
            d="M40 30C40 30 48 39.2 48 44.2C48 48.6 44.4 52 40 52C35.6 52 32 48.6 32 44.2C32 39.2 40 30 40 30Z"
            fill="url(#fuel-drop)"
          />
        </svg>
      );

    case 'logistics':
      // Camión volquete / flete pesado 3D
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="log-cargo" x1="12" y1="22" x2="48" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCD34D" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
            <linearGradient id="log-cab" x1="46" y1="30" x2="68" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <ellipse cx="40" cy="63" rx="26" ry="5.5" fill="#F59E0B" opacity="0.22" />
          <rect x="12" y="24" width="35" height="27" rx="5" fill="url(#log-cargo)" />
          <path d="M47 32H58C61.5 32 64.5 34.5 65.5 38L68 46V51H47V32Z" fill="url(#log-cab)" />
          <path d="M51 35.5H58.5L62 42.5H51V35.5Z" fill="#BAE6FD" />
          <rect x="10" y="50" width="59" height="6" rx="3" fill="#3F3F46" />
          <circle cx="24" cy="57" r="6.5" fill="#18181B" stroke="#FBBF24" strokeWidth="2.8" />
          <circle cx="56" cy="57" r="6.5" fill="#18181B" stroke="#FBBF24" strokeWidth="2.8" />
        </svg>
      );

    case 'payroll':
      // Planillas & Costos laborales 3D (esmeralda, oro y crema)
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="pay-board" x1="20" y1="16" x2="60" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id="pay-coin" x1="44" y1="42" x2="64" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect x="19" y="16" width="38" height="48" rx="8" fill="url(#pay-board)" />
          <rect x="30" y="12" width="16" height="8" rx="4" fill="#FBBF24" />
          <rect x="26" y="28" width="24" height="4" rx="2" fill="#ECFDF5" />
          <rect x="26" y="36" width="18" height="4" rx="2" fill="#A7F3D0" />
          <rect x="26" y="44" width="14" height="4" rx="2" fill="#A7F3D0" />
          <circle cx="53" cy="52" r="11" fill="url(#pay-coin)" />
          <text
            x="53"
            y="56"
            textAnchor="middle"
            fill="#78350F"
            fontSize="12"
            fontWeight="800"
          >
            $
          </text>
        </svg>
      );

    case 'valuation':
      // Valorización / Presupuesto 3D (bloques ascendentes coral, oro y turquesa)
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="val-b1" x1="16" y1="40" x2="28" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
            <linearGradient id="val-b2" x1="34" y1="28" x2="46" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="val-b3" x1="52" y1="18" x2="64" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <rect x="16" y="40" width="12" height="22" rx="4" fill="url(#val-b1)" />
          <rect x="34" y="29" width="12" height="33" rx="4" fill="url(#val-b2)" />
          <rect x="52" y="18" width="12" height="44" rx="4" fill="url(#val-b3)" />
          <path
            d="M18 33L36 22L55 13"
            stroke="#FEF08A"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="55" cy="13" r="3.5" fill="#FEF08A" />
        </svg>
      );

    case 'equipment':
    default:
      // Herramientas & Equipos menores 3D
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className}>
          <defs>
            <linearGradient id="eq-box" x1="16" y1="28" x2="64" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#9A3412" />
            </linearGradient>
          </defs>
          <path
            d="M31 28V22C31 19.8 32.8 18 35 18H45C47.2 18 49 19.8 49 22V28"
            stroke="#FDBA74"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="16" y="27" width="48" height="33" rx="8" fill="url(#eq-box)" />
          <rect x="16" y="39" width="48" height="4" fill="#431407" opacity="0.45" />
          <rect x="36" y="36" width="8" height="10" rx="2.5" fill="#FDE047" />
        </svg>
      );
  }
};
