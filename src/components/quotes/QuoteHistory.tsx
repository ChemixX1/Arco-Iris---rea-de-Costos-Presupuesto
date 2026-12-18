import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, History, RefreshCw, Search, X } from 'lucide-react';
import type { QuoteReport } from '../../quotes';
import { FileArt } from './FileArt';

const dateFormat = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const pageSize = 6;
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface HistoryProps {
  revision: number;
  open: (id: string) => void;
}

export function QuoteHistory({ revision, open }: HistoryProps) {
  const [reports, setReports] = useState<QuoteReport[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [page, setPage] = useState(0);

  useEffect(() => {
    let current = true;
    const api = window.electronAPI?.quotes;
    if (!api) {
      setState('ready');
      return;
    }
    setState('loading');
    api.history().then(rows => {
      if (!current) return;
      setReports(rows);
      setState('ready');
    }).catch(() => {
      if (current) setState('error');
    });
    return () => { current = false; };
  }, [revision, refresh]);

  useEffect(() => {
    setQuery('');
    setFilter('Todos');
    setPage(0);
  }, [revision]);

  const search = normalize(query.trim());
  const rows = reports.filter(({ name, code }) =>
    (filter === 'Todos' || (filter === 'PDF') === /\.pdf$/i.test(name)) &&
    (normalize(name).includes(search) || (code ?? '').toLowerCase().includes(search))
  );
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const start = Math.min(page, last) * pageSize;
  const end = Math.min(start + pageSize, rows.length);

  return (
    <section className="qt-panel qt-history" aria-labelledby="qt-history-title">
      <div className="qt-row qt-toolbar">
        <h2 id="qt-history-title"><History />Historial <span className="qt-count">{rows.length}</span></h2>
        <div className="qt-tools">
          <div className="qt-search">
            <Search size={16} />
            <input type="text" aria-label="Buscar en el historial" placeholder="Buscar archivo" value={query}
              onChange={e => { setPage(0); setQuery(e.target.value); }} />
            {query && <button className="qt-icon" aria-label="Borrar búsqueda" onClick={() => setQuery('')}><X size={14} /></button>}
          </div>
          <div className="qt-filters" role="group" aria-label="Filtrar por formato">
            {['Todos', 'PDF', 'Excel'].map(type => (
              <button key={type} aria-pressed={filter === type} onClick={() => { setFilter(type); setPage(0); }}>
                {type}
              </button>
            ))}
          </div>
          <button className="qt-icon" aria-label="Actualizar historial" title="Actualizar historial"
            disabled={state === 'loading'} onClick={() => setRefresh(value => value + 1)}>
            <RefreshCw className={state === 'loading' ? 'qt-spin' : ''} size={16} />
          </button>
        </div>
      </div>
      {state === 'error' ? (
        <div className="qt-empty" role="alert">
          No se pudo leer la carpeta de informes.
          <button className="qt-secondary" onClick={() => setRefresh(value => value + 1)}>Reintentar</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="qt-empty" role="status">
          {state === 'loading' ? 'Cargando historial…' : reports.length ? 'Ningún informe coincide con el filtro.' : 'Aún no hay informes.'}
        </div>
      ) : (
        <table aria-label="Informes de cotizaciones">
          <thead>
            <tr><th>Archivo</th><th>Fecha y hora</th><th>Partidas</th><th>Código</th><th>Total sin IGV</th><th>Informe</th></tr>
          </thead>
          <tbody>
            {rows.slice(start, end).map(row => (
              <tr key={row.id}>
                <td>
                  <div className="qt-name" title={row.name}>
                    <FileArt small pdf={/\.pdf$/i.test(row.name)} />
                    <span>{row.name}</span>
                  </div>
                </td>
                <td>{dateFormat.format(row.date)} <span className="qt-time">{timeFormat.format(row.date)}</span></td>
                <td>{row.items ?? '—'}</td>
                <td><span className="qt-erp-code">{row.code ?? '—'}</span></td>
                <td>{row.total ? `S/ ${row.total}` : '—'}</td>
                <td>
                  <button className="qt-open" aria-label={`Abrir informe de ${row.name} del ${dateFormat.format(row.date)} a las ${timeFormat.format(row.date)}`} onClick={() => open(row.id)}>
                    Abrir <ArrowUpRight size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {last > 0 && (
        <div className="qt-pages">
          {start + 1} – {end} de {rows.length}
          <button className="qt-icon" disabled={!start} aria-label="Anterior" onClick={() => setPage(start / pageSize - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button className="qt-icon" disabled={end === rows.length} aria-label="Siguiente" onClick={() => setPage(page + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
