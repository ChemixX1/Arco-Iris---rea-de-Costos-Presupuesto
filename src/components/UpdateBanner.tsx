import { useEffect, useState } from 'react';
import '@fontsource/anta/400.css';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import './updateModal.css';

type UpdateStatus = {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
  version?: string;
  percent?: number;
  message?: string;
};

export function UpdateBanner() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' });
  const visible = status.state === 'available' || status.state === 'downloading' || status.state === 'ready';
  const percent = status.state === 'ready' ? 100 : Math.max(0, Math.min(100, status.percent ?? 0));
  const version = status.version ? ` V${status.version}` : '';

  useEffect(() => {
    const api = window.electronAPI?.updates;
    if (!api) return;
    void api.status().then(setStatus).catch(() => {});
    return api.onStatus(setStatus);
  }, []);

  if (!visible) return null;

  return (
    <div className="update-modal-backdrop app-no-drag" role="dialog" aria-modal="true" aria-labelledby="update-modal-title">
      <div className="update-modal">
        <ArcoIrisLogo compact variant="onDark" className="update-modal-logo" />
        <h2 id="update-modal-title">Actualización{version}</h2>
        <div className="update-modal-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="update-modal-count">{percent}%</p>
        <button
          type="button"
          className="update-modal-action"
          disabled={status.state !== 'available'}
          onClick={() => { void window.electronAPI?.updates.download(); }}
        >
          Actualizar
        </button>
      </div>
    </div>
  );
}
