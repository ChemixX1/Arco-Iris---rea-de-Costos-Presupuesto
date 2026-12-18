import { useEffect, useState } from 'react';

interface WindowControlsProps {
  tone: 'intro' | 'login' | 'light';
}

export function WindowControls({ tone }: WindowControlsProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    window.electronAPI?.isMaximized().then(setMaximized).catch(() => {});
    const unsubscribe = window.electronAPI?.onMaximizedChanged((val) => {
      setMaximized(val);
    });
    return () => {
      unsubscribe?.();
    };
  }, []);

  const iconColorClass =
    tone === 'login'
      ? 'text-white/85 hover:text-white'
      : tone === 'light'
        ? 'text-neutral-500 hover:text-black'
        : 'text-slate-300 hover:text-slate-500';

  return (
    <div className="app-no-drag fixed top-0 right-0 z-50 flex h-9 items-center select-none">
      {/* Minimizar - sin sombreado ni fondo en hover */}
      <button
        type="button"
        onClick={() => window.electronAPI?.minimize()}
        aria-label="Minimizar"
        className={`flex h-9 w-11 cursor-pointer items-center justify-center bg-transparent shadow-none outline-none transition-colors duration-300 hover:bg-transparent focus:outline-none ${iconColorClass}`}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M1 5H9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>

      {/* Maximizar / Restaurar - sin sombreado ni fondo en hover */}
      <button
        type="button"
        onClick={() => window.electronAPI?.toggleMaximize()}
        aria-label={maximized ? 'Restaurar' : 'Maximizar'}
        className={`flex h-9 w-11 cursor-pointer items-center justify-center bg-transparent shadow-none outline-none transition-colors duration-300 hover:bg-transparent focus:outline-none ${iconColorClass}`}
      >
        {maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path
              d="M3 1.5H8.5V7M1.5 3H7V8.5H1.5V3Z"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <rect
              x="1.5"
              y="1.5"
              width="7"
              height="7"
              rx="0.5"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </svg>
        )}
      </button>

      {/* Cerrar - sin sombreado ni caja roja de fondo en hover */}
      <button
        type="button"
        onClick={() => window.electronAPI?.close()}
        aria-label="Cerrar"
        className={`flex h-9 w-11 cursor-pointer items-center justify-center bg-transparent shadow-none outline-none transition-colors duration-300 hover:bg-transparent focus:outline-none ${iconColorClass}`}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path
            d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
