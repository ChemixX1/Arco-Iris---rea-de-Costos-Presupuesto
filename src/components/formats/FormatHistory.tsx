import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import historyIcon from '../../assets/quote-history.svg';
import type { FormatHistorySummary } from '../../formats';

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pageSize = 5;

function changeSummary(entry: FormatHistorySummary) {
  if (entry.changeCount === 1) return '1 cambio';
  if (entry.changeCount > 1) return `${entry.changeCount} cambios`;
  if (entry.noticeCount === 1) return '1 aviso';
  if (entry.noticeCount > 1) return `${entry.noticeCount} avisos`;
  return 'Sin cambios';
}

interface Props {
  entries: FormatHistorySummary[];
  loading: boolean;
  disabled: boolean;
  error: string;
  onRefresh: () => void;
  onSelect: (entry: FormatHistorySummary) => void;
}

export function FormatHistory({
  entries,
  loading,
  disabled,
  error,
  onRefresh,
  onSelect,
}: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);

  const term = normalize(query.trim());
  const filtered = useMemo(
    () =>
      term
        ? entries.filter(item =>
            normalize(
              [item.codigo, item.cotizacion, item.cliente, item.ruc, item.descripcion].join(' '),
            ).includes(term),
          )
        : entries,
    [entries, term],
  );

  const pageCount = Math.ceil(filtered.length / pageSize);
  const safePage = pageCount ? Math.min(page, pageCount - 1) : 0;
  const offset = safePage * pageSize;
  const firstPage = Math.max(0, Math.min(safePage - 2, pageCount - 5));

  return (
    <section className="fm-history" aria-label="Historial de formatos generados">
      <div className="fm-history-card">
        <div className="fm-history-toolbar">
          <h2 className="fm-history-title">
            <img src={historyIcon} width={22} height={22} alt="" draggable={false} />
            <span>Historial</span>
          </h2>
          <div className="fm-history-tools">
            <div className="fm-history-search" onClick={() => searchInput.current?.focus()}>
              <Search size={16} aria-hidden="true" />
              <input
                ref={searchInput}
                type="text"
                aria-label="Buscar en el historial"
                placeholder="Buscar"
                value={query}
                onChange={event => {
                  setPage(0);
                  setQuery(event.target.value);
                }}
              />
              {query && (
                <button
                  type="button"
                  className="fm-icon-btn"
                  aria-label="Limpiar búsqueda del historial"
                  onClick={() => {
                    setQuery('');
                    setPage(0);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="fm-icon-btn fm-refresh-btn"
              aria-label="Actualizar historial"
              title="Actualizar historial"
              disabled={loading || disabled}
              onClick={onRefresh}
            >
              <RefreshCw size={15} className={loading ? 'fm-spin' : ''} />
            </button>
          </div>
        </div>

        <div
          className="fm-history-scroll light-scroll"
          style={{ '--fm-page-size': pageSize } as CSSProperties}
        >
          <table aria-label="Historial de cotizaciones formateadas" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Cliente</th>
                <th scope="col">Descripción</th>
                <th scope="col">Fecha</th>
                <th scope="col">Cambios</th>
              </tr>
            </thead>
            <tbody>
              {!filtered.length ? (
                <tr>
                  <td colSpan={5}>
                    <div className="fm-history-empty" role="status">
                      {loading
                        ? 'Cargando historial…'
                        : error ||
                          (term
                            ? 'Sin resultados para tu búsqueda.'
                            : 'Aún no hay documentos en el historial.')}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.slice(offset, offset + pageSize).map(entry => (
                  <tr
                    key={entry.id}
                    className={disabled ? undefined : 'fm-history-row'}
                    onClick={() => {
                      if (!disabled) onSelect(entry);
                    }}
                  >
                    <td>
                      <button
                        type="button"
                        className="fm-history-code"
                        disabled={disabled}
                        aria-haspopup="dialog"
                        onClick={event => {
                          event.stopPropagation();
                          if (!disabled) onSelect(entry);
                        }}
                      >
                        {entry.codigo}
                      </button>
                    </td>
                    <td title={entry.cliente}>{entry.cliente}</td>
                    <td title={entry.descripcion}>{entry.descripcion}</td>
                    <td className="fm-tabular">{entry.fecha}</td>
                    <td data-changed={entry.changeCount > 0}>{changeSummary(entry)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="fm-history-footer">
          {pageCount > 1 && (
            <nav className="fm-pages" aria-label="Páginas del historial">
              <button
                type="button"
                disabled={safePage === 0}
                aria-label="Anterior"
                onClick={() => setPage(safePage - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: Math.min(5, pageCount) }, (_, i) => {
                const index = firstPage + i;
                return (
                  <button
                    type="button"
                    key={index}
                    aria-label={`Página ${index + 1}`}
                    aria-current={index === safePage ? 'page' : undefined}
                    onClick={() => setPage(index)}
                  >
                    {index + 1}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={safePage === pageCount - 1}
                aria-label="Siguiente"
                onClick={() => setPage(safePage + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
