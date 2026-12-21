import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, SquarePen, X } from 'lucide-react';
import historyIcon from '../../assets/quote-history.svg';
import { demoQuoteDetail, demoReports } from '../../data/demoReports';
import { isMissingConnector, type QuoteReport } from '../../quotes';
import { useQuoteError } from './QuoteNotices';
import { QuoteHistoryPreview } from './QuoteHistoryPreview';

const normalize = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pageSize = 5;
const retryDelay = 5000;

export function QuoteHistory({revision, select, disabled}: {
  revision:number; select:(code:string)=>void; disabled:boolean;
}) {
  const [reports, setReports] = useState<QuoteReport[] | null>();
  const demo = reports === null;
  const rows = useMemo(() => reports === null ? demoReports(new Date(), pageSize * 3) : reports ?? [], [reports]);
  const [busy,setBusy]=useState(true);
  const [problem, setProblem] = useState('');
  const notify = useQuoteError();
  const [reload,setReload]=useState(0);
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const [view, setView] = useState<{report: QuoteReport; demo: boolean}>();

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const api = window.electronAPI?.quotes;
    setBusy(true);
    setProblem('');

    async function load() {
      let data: QuoteReport[] | null = null;
      try {
        if (api) data = await api.history();
      } catch (err) {
        if (!active) return;
        const detail = err instanceof Error ? err.message.replace(/^.*?Error: /, '') : 'No se pudo consultar el historial.';
        // Compatibilidad con la versión de escritorio que aún devuelve un error al faltar el archivo.
        if (!isMissingConnector(detail)) {
          setProblem(detail);
          setReports([]);
          notify(detail);
          return;
        }
      } finally {
        if (active) setBusy(false);
      }
      if (!active) return;
      if (data === null) {
        setReports(api ? [] : null);
        if (api) {
          setProblem('Falta instalar el conector de cotizaciones.');
          timer = window.setTimeout(load, retryDelay);
        }
        return;
      }
      setProblem('');
      setReports(data.slice(0, 50));
      setPage(0);
    }

    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [revision, reload, notify]);

  useEffect(() => {
    setPage(0);
    setQuery('');
  }, [demo]);

  const term = normalize(query.trim());
  const filtered = rows.filter(r => normalize([r.client, r.code, r.subject, r.state].join(' ')).includes(term));
  const offset = page * pageSize;
  const pageCount = Math.ceil(filtered.length / pageSize);
  const firstPage = Math.max(0, Math.min(page - 2, pageCount - 5));
  return (<>
    <section className="qt-panel qt-history qt-live" aria-label="Cotizaciones del ERP">
      <div className="qt-row qt-toolbar">
        <h2><img src={historyIcon} width={24} height={24} alt="" draggable={false} />Historial de ERP
          <span className="qt-connection" role="status" data-connected={!busy && !problem && !demo}>
            {busy ? 'Conectando…' : problem ? 'Sin conexión' : demo ? 'Demostración' : 'Conectado'}
          </span>
        </h2>
        <div className="qt-tools">
          <div className="qt-search">
            <Search size={18}/>
            <input aria-label="Buscar en el historial" placeholder="Buscar" value={query}
              onChange={e=>{setPage(0);setQuery(e.target.value);}} />
            {query && <button className="qt-icon" aria-label="Limpiar" onClick={()=>{setQuery('');setPage(0);}}><X size={14}/></button>}
          </div>
          <button className="qt-icon" aria-label="Actualizar" disabled={busy || disabled} onClick={()=>setReload(n=>n+1)}>
            <RefreshCw size={16} className={busy?'qt-spin':''}/>
          </button>
        </div>
      </div>
      <div className="qt-history-scroll" style={{ '--qt-page-size': pageSize } as CSSProperties}>
        <table aria-label="Historial de ERP" aria-busy={busy}>
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Cliente</th>
              <th scope="col">Descripción</th>
              <th scope="col">Registro</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {!filtered.length ? (
              <tr>
                <td colSpan={5}>
                  <div className="qt-empty" role="status">
                    {busy ? 'Conectando…' : problem || 'Sin resultados'}
                  </div>
                </td>
              </tr>
            ) : filtered.slice(offset, offset + pageSize).map(r => (
              <tr key={r.code} className={disabled ? undefined : 'qt-history-entry'}
                onClick={() => {
                  if (!disabled) setView({ report: demo ? demoQuoteDetail(r) : r, demo });
                }}>
                <td>
                  <div className="qt-history-code">
                    <button type="button" className="qt-open" disabled={disabled} aria-haspopup="dialog">
                      {r.code}
                    </button>
                    {!demo && r.state === 'EMITIDO' && (
                      <button type="button" className="qt-use-code" disabled={disabled}
                        aria-label={`Completar ${r.code}`} title="Usar código para completar"
                        onClick={event => { event.stopPropagation(); select(r.code); }}>
                        <SquarePen size={15} />
                      </button>
                    )}
                  </div>
                </td>
                <td title={r.client}>{r.client}</td>
                <td title={r.subject}>{r.subject}</td>
                <td>{r.date.split(' ')[0]}</td>
                <td>{r.state}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="qt-history-footer">
        {pageCount > 1 && (
          <nav className="qt-pages" aria-label="Páginas del historial">
            <button type="button" disabled={page === 0} aria-label="Anterior" onClick={() => setPage(page - 1)}>
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: Math.min(5, pageCount) }, (_, i) => {
              const index = firstPage + i;
              return (
                <button type="button" key={index} aria-label={`Página ${index + 1}`}
                  aria-current={index === page ? 'page' : undefined} onClick={() => setPage(index)}>
                  {index + 1}
                </button>
              );
            })}
            <button type="button" disabled={page === pageCount - 1} aria-label="Siguiente" onClick={() => setPage(page + 1)}>
              <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </div>
    </section>
    {view && <QuoteHistoryPreview {...view} close={() => setView(undefined)} />}
  </>);
}
