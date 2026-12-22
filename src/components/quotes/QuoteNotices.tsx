import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

const ErrorContext = createContext<(message: string) => void>(() => {});
export const useQuoteError = () => useContext(ErrorContext);
const AdviceContext = createContext<(message?: string, text?: string) => void>(() => {});

export function useQuoteAdvice(message?: string, text?: string) {
  const update = useContext(AdviceContext);
  useEffect(() => update(message, text), [update, message, text]);
}

export function QuoteNotices({ active, children }: { active: boolean; children: ReactNode }) {
  const popup = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<{ message: string }>();
  const [advice, setAdvice] = useState<{ message?: string; text?: string }>({});
  const update = useCallback((message?: string, text?: string) => setAdvice({ message, text }), []);
  const notify = useCallback((message: string) => {
    if (popup.current) setNotice(message ? { message } : undefined);
  }, []);
  // Una respuesta tardía no debe sustituir un aviso más reciente ni reabrir uno descartado.
  const tip = notice && notice.message === advice.message ? advice.text : undefined;

  useEffect(() => {
    const element = popup.current;
    if (!active) {
      setNotice(undefined);
      return;
    }
    if (!notice || !element) return;
    element.showPopover();
    return () => {
      if (element.matches(':popover-open')) element.hidePopover();
    };
  }, [active, notice]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), tip ? 11000 : 6500);
    return () => window.clearTimeout(timer);
  }, [notice, tip]);

  return (
    <ErrorContext.Provider value={notify}>
      <AdviceContext.Provider value={update}>{children}</AdviceContext.Provider>
      {active && (
        <div ref={popup} className="qt-notice app-no-drag" popover="manual">
          <span className="qt-notice-codex" role="img" aria-label="Codex trabajando" />
          <div role="alert" aria-atomic="true">
            <strong>{notice?.message}</strong>
            {tip && <p>{tip}</p>}
          </div>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setNotice(undefined)}>
            <X size={16} />
          </button>
        </div>
      )}
    </ErrorContext.Provider>
  );
}
