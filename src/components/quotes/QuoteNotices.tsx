import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

const ErrorContext = createContext<(message: string) => void>(() => {});
export const useQuoteError = () => useContext(ErrorContext);

export function QuoteNotices({ active, children }: { active: boolean; children: ReactNode }) {
  const popup = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<{ message: string }>();
  const notify = useCallback((message: string) => {
    if (popup.current && message) setNotice({ message });
  }, []);

  useEffect(() => {
    const element = popup.current;
    if (!active) {
      setNotice(undefined);
      return;
    }
    if (!notice || !element) return;
    // La capa superior permite mostrar errores incluso con un diálogo abierto.
    element.showPopover();
    const timer = window.setTimeout(() => setNotice(undefined), 5000);
    return () => {
      window.clearTimeout(timer);
      if (element.matches(':popover-open')) element.hidePopover();
    };
  }, [active, notice]);

  return (
    <ErrorContext.Provider value={notify}>
      {children}
      {active && (
        <div ref={popup} className="qt-notice app-no-drag" popover="manual" role="alert" aria-atomic="true">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{notice?.message}</span>
        </div>
      )}
    </ErrorContext.Provider>
  );
}
