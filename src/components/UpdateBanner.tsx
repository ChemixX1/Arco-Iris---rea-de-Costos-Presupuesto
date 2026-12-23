import { useEffect, useState } from 'react';

type UpdateStatus = {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
  version?: string;
  percent?: number;
  message?: string;
};

export function UpdateBanner() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' });

  useEffect(() => {
    const api = window.electronAPI?.updates;
    if (!api) return;
    void api.status().then(setStatus).catch(() => {});
    return api.onStatus(setStatus);
  }, []);

  if (status.state === 'idle' || status.state === 'checking' || status.state === 'none') return null;
  if (status.state === 'error') return null;

  const label = status.state === 'ready'
    ? `Actualización ${status.version ?? ''} lista`.trim()
    : status.state === 'downloading'
      ? `Descargando actualización ${status.percent ?? 0}%`
      : `Hay una actualización ${status.version ?? ''}`.trim();

  return (
    <div className="app-no-drag" role="status" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      margin: '0 11px',
      padding: '8px 12px',
      borderRadius: 10,
      background: '#0f3f9e',
      color: '#ffffff',
      fontSize: 13,
    }}>
      <span>{label}</span>
      {status.state === 'ready' && (
        <button
          type="button"
          onClick={() => { void window.electronAPI?.updates.install(); }}
          style={{
            border: 0,
            borderRadius: 8,
            padding: '6px 10px',
            background: '#ffffff',
            color: '#0f3f9e',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Reiniciar y actualizar
        </button>
      )}
    </div>
  );
}
