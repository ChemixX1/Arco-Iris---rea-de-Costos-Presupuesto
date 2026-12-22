import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import './confirmationDialog.css';

type Request = { message: string; resolve: (accepted: boolean) => void };
type AskConfirmation = (message: string) => Promise<boolean>;

const ConfirmationContext = createContext<AskConfirmation | null>(null);

export function useConfirmation() {
  const ask = useContext(ConfirmationContext);
  if (!ask) throw new Error('ConfirmationProvider is required');
  return ask;
}

function ConfirmationDialog({ request, finish }: { request: Request; finish: (accepted: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="app-confirm app-no-drag"
      aria-labelledby="app-confirm-title"
      aria-describedby="app-confirm-message"
      onCancel={event => { event.preventDefault(); finish(false); }}
    >
      <div className="app-confirm-brand">
        <ArcoIrisLogo variant="onDark" />
        <h2 id="app-confirm-title">Confirmación</h2>
      </div>
      <p id="app-confirm-message" className="app-confirm-message">{request.message}</p>
      <div className="app-confirm-actions">
        <button type="button" className="app-confirm-cancel" onClick={() => finish(false)}>Cancelar</button>
        <button type="button" className="app-confirm-accept" onClick={() => finish(true)}>Aceptar</button>
      </div>
    </dialog>
  );
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const pending = useRef<Request[]>([]);

  const ask = useCallback<AskConfirmation>(message => new Promise(resolve => {
    const next = { message, resolve };
    pending.current.push(next);
    if (pending.current.length === 1) setRequest(next);
  }), []);

  const finish = useCallback((accepted: boolean) => {
    const current = pending.current.shift();
    setRequest(pending.current[0] ?? null);
    current?.resolve(accepted);
  }, []);

  useEffect(() => () => {
    for (const item of pending.current.splice(0)) item.resolve(false);
  }, []);

  return (
    <ConfirmationContext.Provider value={ask}>
      {children}
      {request && <ConfirmationDialog key={request.message} request={request} finish={finish} />}
    </ConfirmationContext.Provider>
  );
}
