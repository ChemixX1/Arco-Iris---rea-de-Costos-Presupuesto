import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, LoaderCircle, MessageCircle, Sparkles, Trash2, X } from 'lucide-react';
import type { AssistantTurn } from '../../quotes';
import type { QuoteHelp } from './quoteHelp';
import { useQuoteError } from './QuoteNotices';

export function QuoteAdvice({ help }: { help: NonNullable<QuoteHelp> }) {
  return (
    <div className="qt-advice">
      <div role="status">
        <strong>
          {help.pending ? <LoaderCircle className="qt-spin" size={16} /> : <Sparkles size={16} />}
          {help.pending ? 'Revisando el problema…' : help.generated ? 'Asistente IA' : 'Sugerencia local'}
        </strong>
        <p>{help.text}</p>
      </div>
    </div>
  );
}

export function QuoteAssistant({ working, help }: { working: boolean; help: QuoteHelp }) {
  const notify = useQuoteError();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, waiting]);

  function open() {
    if (!dialog.current?.open) dialog.current?.showModal();
    input.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (waiting || help?.pending || !text) return;
    open();
    const api = window.electronAPI?.quotes;
    if (!api?.ask) return notify('Abre la aplicación de escritorio actualizada para usar el asistente.');
    const next: AssistantTurn[] = [...turns, { role: 'user', text }];
    setTurns(next);
    setDraft('');
    setWaiting(true);
    try {
      const context: AssistantTurn[] = help ? [
        { role: 'user', text: help.question },
        { role: 'model', text: help.text },
      ] : [];
      const request = [...context, ...next.slice(context.length - 9)];
      const answer = await api.ask(request.map(turn => ({ ...turn, text: turn.text.slice(0, 12000) })));
      setTurns([...next, { role: 'model', text: answer.text }]);
    } catch (err) {
      notify(err instanceof Error ? err.message.replace(/^.*?Error: /, '') : 'No se pudo consultar a Gemini.');
      setTurns(turns);
      setDraft(text);
    } finally {
      setWaiting(false);
    }
  }

  function prompt(inDialog = false) {
    return (
      <form className="qt-prompt" onSubmit={submit}>
        <input ref={inDialog ? input : undefined} value={draft} onChange={e => setDraft(e.target.value)}
          maxLength={2000} readOnly={waiting} autoComplete="off" placeholder={help ? 'Pregunta sobre este error' : 'Pregunta sobre tu cotización'}
          aria-label="Pregunta al asistente" />
        <button type="submit" disabled={waiting || help?.pending || !draft.trim()} aria-label="Enviar pregunta">
          {waiting || help?.pending ? <LoaderCircle size={18} className="qt-spin" /> : <ArrowUp size={18} />}
        </button>
      </form>
    );
  }

  return (
    <aside className="qt-assistant" aria-labelledby="qt-assistant-title">
      <h2 id="qt-assistant-title">Asistente IA</h2>
      <button type="button" className="qt-chat-open" aria-label="Abrir conversación" onClick={open}
        data-advice={!!help} title={help ? 'Ver sugerencia del asistente' : 'Abrir conversación'}>
        <MessageCircle size={18} />
      </button>
      <span className="qt-mascot" data-working={working || waiting || help?.pending} role="img" aria-label="Mascota del asistente" />
      {prompt()}
      <dialog className="qt-dialog qt-chat" ref={dialog} closedby="any" aria-label="Asistente de cotizaciones">
        <div className="qt-row">
          <h2>Asistente IA</h2>
          <button type="button" className="qt-icon" disabled={waiting || (!turns.length && !draft)}
            aria-label="Borrar conversación" onClick={() => { setTurns([]); setDraft(''); }}>
            <Trash2 size={17} />
          </button>
          <button type="button" className="qt-icon" aria-label="Cerrar" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
        </div>
        {help && <QuoteAdvice help={help} />}
        <div className="qt-chat-log light-scroll" ref={log} role="log">
          {turns.map(({ role, text }, i) => <p key={i} data-role={role}>{text}</p>)}
          {waiting && <LoaderCircle className="qt-spin" size={20} aria-label="Consultando" />}
        </div>
        {prompt(true)}
      </dialog>
    </aside>
  );
}
