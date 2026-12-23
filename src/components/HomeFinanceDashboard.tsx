import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ListFilter, RefreshCw, Search, WifiOff, X } from 'lucide-react';
import { normalize } from '../data/partners';
import { findPartner, isGloria } from '../data/partners';
import { getCompanyLogo } from './formats/companyLogos';
import type { QuoteReport } from '../quotes';
import {
  parseReports,
  periods,
  stateFilters,
  summarize,
  type Bucket,
  type Client,
  type Period,
  type Report,
  type StateFilter,
} from './homeMetrics';
import '@fontsource/anta/400.css';
import './homeDashboard.css';
import { buildPortfolio, CompanyPortfolio } from './CompanyPortfolio';

type Snapshot = { rows: Report[]; at: Date; version: number };
type Detail = { title: string; state?: string; client?: string; companyId?: string };
type Summary = ReturnType<typeof summarize>;

const CACHE_KEY = 'arco-iris.home-reports.v1';
const updateMs = 5 * 60 * 1000;
const formatCount = (value: number) => value.toLocaleString('es-PE');
const titles: Record<string, string> = { EMITIDO: 'Emitida', APROBADO: 'Aprobada', ANULADO: 'Anulada' };
const countTitles: Record<StateFilter, string> = {
  TODOS: 'Todas las Cotizaciones',
  EMITIDO: 'Cotizaciones emitidas',
  APROBADO: 'Cotizaciones aprobadas',
  ANULADO: 'Cotizaciones anuladas',
};
const stateOrder = [
  { state: 'APROBADO', label: 'Aprobadas', color: 'var(--chart-blue)' },
  { state: 'EMITIDO', label: 'Emitidas', color: 'var(--chart-light)' },
  { state: 'ANULADO', label: 'Anuladas', color: '#c9cfd9' },
];
const normalizeText = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export const money = (n: number) => 'S/ ' + n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usdMoney = (n: number) => 'US$ ' + n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function short(n: number) {
  if (n >= 1e6) return (n / 1e6).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e8 ? 0 : 2 }) + ' M';
  if (n >= 1e3) return (n / 1e3).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e5 ? 0 : 1 }) + ' mil';
  return n.toLocaleString('es-PE', { maximumFractionDigits: 0 });
}
const compact = (n: number) => 'S/ ' + short(n);

function readCachedSnapshot(): Snapshot | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { rows?: QuoteReport[]; at?: string };
    if (!parsed || !Array.isArray(parsed.rows) || typeof parsed.at !== 'string') return undefined;
    const at = new Date(parsed.at);
    if (Number.isNaN(at.getTime())) return undefined;
    return { rows: parseReports(parsed.rows), at, version: 0 };
  } catch {
    return undefined;
  }
}

function writeCachedSnapshot(rows: QuoteReport[], at: Date) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ rows, at: at.toISOString() }));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

function useReports() {
  const [snapshot, setSnapshot] = useState<Snapshot | undefined>(readCachedSnapshot);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const last = useRef(0);
  const mounted = useRef(false);
  const missing = useRef(Infinity);
  const follow = useRef<number>(undefined);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    window.clearTimeout(follow.current);
    setBusy(true);
    try {
      const api = window.electronAPI?.quotes;
      if (!api) throw new Error('Abre la aplicación de escritorio para consultar el ERP.');
      const status = await api.status();
      if (!status.python) throw new Error('No se encontró Python 3.12 para conectar con el ERP.');
      if (!status.connector) throw new Error('El conector del ERP no está instalado. Falta envio_directo.py.');
      if (!status.erpReachable) throw new Error('No se pudo alcanzar el ERP en la red de la empresa.');
      if (!status.credentials) throw new Error('Falta configurar el acceso al ERP para este usuario de Windows.');
      const rawRows = await api.history('dashboard');
      const rows = parseReports(rawRows);
      const at = new Date();
      writeCachedSnapshot(rawRows, at);
      if (mounted.current) {
        setSnapshot(prev => ({ rows, at, version: (prev?.version ?? 0) + 1 }));
        setError('');
        // Los montos se leen por tandas: se continúa mientras la lectura avance.
        const left = rows.filter(r => r.amountPending).length;
        if (left && left < missing.current) follow.current = window.setTimeout(() => void refresh(), 1200);
        missing.current = left || Infinity;
      }
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'No se pudo consultar el ERP.');
    } finally {
      last.current = Date.now();
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const resume = () => {
      if (!document.hidden && Date.now() - last.current >= 60000) void refresh();
    };
    const kickoff = window.setTimeout(() => void refresh(), 30);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, updateMs);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      mounted.current = false;
      window.clearTimeout(kickoff);
      window.clearInterval(timer);
      window.clearTimeout(follow.current);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [refresh]);
  return { snapshot, busy, error, refresh };
}

function DashboardSelect<T extends string>({
  value,
  options,
  label,
  icon,
  onChange,
}: {
  value: T;
  options: readonly { id: T; label: string }[];
  label: string;
  icon: ReactNode;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => options.findIndex(option => option.id === value));
  const activeIndexRef = useRef(activeIndex);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (open) setActiveIndex(Math.max(0, options.findIndex(option => option.id === value)));
  }, [open, value, options]);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex(i => (i + 1) % options.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(i => (i - 1 + options.length) % options.length);
      } else if (event.key === 'Enter' || event.key === ' ') {
        const target = event.target as HTMLElement | null;
        if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
        event.preventDefault();
        const option = options[activeIndexRef.current];
        if (option) onChange(option.id);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onChange, options]);

  return (
    <div className="hm-period-wrap" ref={wrapRef} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button
        type="button"
        ref={triggerRef}
        className="hm-select hm-period-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-open={open}
        onClick={() => setOpen(prev => !prev)}
      >
        {icon}
        <span>{options.find(option => option.id === value)?.label}</span>
        <ChevronDown size={15} className="hm-period-chevron" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={label}
            className="hm-period-menu"
            initial={{ y: -4, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -3, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {options.map((option, index) => {
              const selected = option.id === value;
              const focused = index === activeIndex;
              return (
                <li key={option.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-focused={focused}
                    onClick={() => {
                      onChange(option.id);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                  >
                    <span>{option.label}</span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function niceScale(peak: number, steps = 4) {
  const raw = Math.max(peak, 1) / steps;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const tick = [1, 2, 2.5, 5, 10].map(f => f * mag).find(t => t >= raw) ?? 10 * mag;
  return { tick, top: tick * steps };
}

function Axis({ top, tick, format }: { top: number; tick: number; format: (n: number) => string }) {
  return <>{[4, 3, 2, 1, 0].map(k => (
    <div key={k} className="hm-gridline" style={{ top: (100 - k * tick / top * 100) + '%' }}><span>{format(tick * k)}</span></div>
  ))}</>;
}

function ChartCurve({ points, partial, bars = false }: {
  points: { x: number; y: number }[];
  partial: boolean;
  bars?: boolean;
}) {
  if (points.length < 2) return null;
  const pathFor = (items: typeof points) => items.reduce((d, p, i) => {
    if (!i) return 'M' + p.x + ' ' + p.y;
    const prev = items[i - 1];
    const dx = (p.x - prev.x) * 0.39;
    return d + ' C' + (prev.x + dx) + ' ' + prev.y + ' ' + (p.x - dx) + ' ' + p.y + ' ' + p.x + ' ' + p.y;
  }, '');
  const line = pathFor(points);
  return (
    <svg className={bars ? 'hm-amount-curve' : undefined} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
      {!bars && <>
        <defs><linearGradient id="hm-blue-area" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--chart-blue)" stopOpacity=".24" /><stop offset="1" stopColor="var(--chart-blue)" stopOpacity="0" />
        </linearGradient></defs>
        <path d={line + ' L100 100 L0 100 Z'} fill="url(#hm-blue-area)" />
      </>}
      <g stroke="var(--chart-blue)" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d={partial ? pathFor(points.slice(0, -1)) : line} vectorEffect="non-scaling-stroke" />
        {partial && <path d={pathFor(points.slice(-2))} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />}
      </g>
    </svg>
  );
}

function AmountChart({ buckets, partial, stateFilter }: { buckets: Bucket[]; partial: boolean; stateFilter: StateFilter }) {
  const [active, setActive] = useState<number>();
  const { tick, top } = niceScale(Math.max(...buckets.map(b => b.amount)));
  const points = buckets.map((b, i) => ({
    x: (i + 0.5) * 100 / buckets.length, y: 100 - 100 * b.amount / top,
  }));
  const spacing = buckets.some(b => b.label.includes(' ')) ? Math.ceil(buckets.length / 7) : 1;
  const amountLabel = stateFilter === 'ANULADO' ? 'Anulado' : stateFilter === 'EMITIDO' ? 'Emitido' : 'Cotizado';
  return (
    <div className="hm-chart hm-columns" role="group" aria-label="Monto cotizado por período">
      <Axis top={top} tick={tick} format={short} />
      <ChartCurve points={points} partial={partial} bars />
      <div className="hm-cols">
        {buckets.map((b, i) => (
          <div
            key={b.title}
            className="hm-col"
            tabIndex={0}
            role="img"
            aria-label={`${b.title}: ${money(b.amount)}, aprobado ${money(b.approved)}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(undefined)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(undefined)}
            data-active={active === i}
          >
            <i style={{ height: 100 * b.amount / top + '%' }}>
              <i style={{ height: b.amount ? 100 * b.approved / b.amount + '%' : 0 }} />
            </i>
            {points.length > 1 && <em className="hm-amount-point" style={{ top: points[i].y + '%' }} />}
            {(i === buckets.length - 1 || (i % spacing === 0 && i + spacing < buckets.length)) && <span>{b.label}</span>}
            {active === i && (
              <b
                className={i > buckets.length * 0.75 ? 'end' : i < buckets.length * 0.25 ? 'start' : ''}
                style={{ bottom: Math.min(100 * b.amount / top, 82) + '%' }}
              >
                <strong>{b.title}</strong>
                <span><em />{amountLabel} {money(b.amount)}</span>
                {stateFilter !== 'ANULADO' && stateFilter !== 'EMITIDO' && (
                  <span><em data-approved />Aprobado {money(b.approved)}</span>
                )}
                <small>{formatCount(b.count)} cotizaciones</small>
              </b>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function CountChart({ buckets, partial }: { buckets: Bucket[]; partial: boolean }) {
  const [active, setActive] = useState<number>();
  const { tick, top } = niceScale(Math.max(...buckets.map(b => b.count)));
  const points = buckets.map((b, i) => ({
    ...b, x: buckets.length === 1 ? 50 : i * 100 / (buckets.length - 1), y: 100 - 100 * b.count / top,
  }));
  const spacing = Math.ceil(points.length / 8);
  return (
    <div className="hm-chart" role="group" aria-label="Cantidad de cotizaciones por período">
      <Axis top={top} tick={tick} format={n => formatCount(Math.round(n))} />
      <ChartCurve points={points} partial={partial} />
      {points.map((p, i) => (
        <div
          key={p.title}
          className="hm-point"
          style={{ left: p.x + '%', width: Math.min(100, 100 / Math.max(points.length - 1, 1)) + '%' }}
          onMouseEnter={() => setActive(i)}
          onMouseLeave={() => setActive(undefined)}
          onFocus={() => setActive(i)}
          onBlur={() => setActive(undefined)}
          tabIndex={0}
          role="img"
          aria-label={p.title + ', ' + p.count + ' cotizaciones'}
        >
          <i style={{ top: p.y + '%' }} className={active === i || i === points.length - 1 ? 'highlight' : ''} />
          {buckets.length <= 12 && active !== i && (
            <strong className="hm-count-label" style={{ top: p.y + '%' }}>{formatCount(p.count)}</strong>
          )}
          {(i === points.length - 1 || (i % spacing === 0 && i + spacing <= points.length - 1)) && <span>{p.label}</span>}
          {active === i && (
            <b className={p.x > 80 ? 'end' : p.x < 20 ? 'start' : ''} style={{ top: p.y + '%' }}>
              <strong>{p.title}</strong>
              <small>{formatCount(p.count)} {p.count === 1 ? 'Cotización' : 'Cotizaciones'}</small>
            </b>
          )}
        </div>
      ))}
    </div>
  );
}

function StateDonut({ data, open }: { data: Summary; open: (d: Detail) => void }) {
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const total = data.periodRows.length;
  const cycle = stateOrder.length + 1;
  const index = step % cycle - 1;
  const active = hovered ?? focused ?? stateOrder[index]?.state;
  const before = stateOrder.slice(0, Math.max(0, index)).reduce(
    (sum, item) => sum + (data.states.get(item.state) ?? 0), 0,
  );
  const center = index < 0 ? 0 : before + (data.states.get(stateOrder[index].state) ?? 0) / 2;
  const angle = total ? -360 * (Math.floor(step / cycle) + center / total) : 0;

  useEffect(() => {
    if (paused || reducedMotion || hovered || focused) return;
    const timer = window.setInterval(() => setStep(value => value + 1), 4200);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion, hovered, focused]);
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  const shown = stateOrder.find(s => s.state === active);
  return (
    <div className="hm-donut">
      <svg viewBox="0 0 100 100" role="img" aria-label="Cotizaciones por estado" style={{ transform: `rotate(${angle}deg)` }}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#eef3fb" strokeWidth="11" />
        {stateOrder.map(s => {
          const n = data.states.get(s.state) ?? 0;
          const len = total ? c * n / total : 0;
          const seg = <circle key={s.state} cx="50" cy="50" r={r} fill="none" stroke={s.color}
            strokeWidth={11} strokeDasharray={`${Math.max(len - (n < total ? 1.2 : 0), 0)} ${c}`}
            strokeDashoffset={-offset} transform="rotate(-90 50 50)"
            onMouseEnter={() => setHovered(s.state)} onMouseLeave={() => setHovered(undefined)} />;
          offset += len;
          return seg;
        })}
      </svg>
      <button
        type="button"
        className="hm-donut-center"
        disabled={!!reducedMotion}
        title={paused ? 'Reanudar rotación' : 'Pausar rotación'}
        onClick={() => setPaused(value => !value)}
      >
        <b key={active}>{formatCount(shown ? data.states.get(shown.state) ?? 0 : total)}</b>
        <span>{shown ? shown.label : 'Cotizaciones'}</span>
      </button>
      <ul>
        {stateOrder.map(s => {
          const n = data.states.get(s.state) ?? 0;
          return (
            <li key={s.state}>
              <button
                type="button"
                onFocus={() => setFocused(s.state)}
                onBlur={() => setFocused(undefined)}
                onMouseEnter={() => setHovered(s.state)}
                onMouseLeave={() => setHovered(undefined)}
                onClick={() => open({ title: s.label, state: s.state })}
              >
                <i style={{ background: s.color }} />
                <span>{s.label}</span>
                <b>{total ? Math.round(100 * n / total) : 0}%</b>
                <small>{compact(data.stateAmounts.get(s.state) ?? 0)}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function clientLabel(name: string) {
  return (findPartner(name)?.label ?? name.replace(/\s+S\.?\s*A\.?\s*(?:A\.?|C\.?)?$/i, '')).toLocaleUpperCase('es-PE');
}

function CompanyMark({ name }: { name: string }) {
  const partner = findPartner(name);
  const logo = partner && getCompanyLogo(partner.slug);
  if (logo) return <img className="hm-mark" data-company={partner.slug} src={logo} alt="" draggable={false} />;
  return <span className="hm-company-name">{clientLabel(name).slice(0, 2).toUpperCase()}</span>;
}

function CompanyRanking({ clients, open }: { clients: Client[]; open: (d: Detail) => void }) {
  const top = clients.filter(c => c.amount > 0).slice(0, 4);
  const peak = top[0]?.amount || 1;
  top.sort((a, b) => Number(isGloria(a.name)) - Number(isGloria(b.name)) || a.amount - b.amount);
  if (!top.length) return <p className="hm-empty">Sin montos en este período.</p>;
  return (
    <div className="hm-companies">
      {top.map(c => (
        <button
          type="button"
          key={c.id}
          title={c.name + ' · ' + money(c.amount)}
          aria-label={clientLabel(c.name) + ', cotizado ' + money(c.amount) + ', aprobado ' + money(c.approved)}
          onClick={() => open({ title: c.name, client: c.id })}
        >
          <span className="hm-company-plot" aria-hidden="true">
            <span className="hm-company-column" style={{ height: 100 * c.amount / peak + '%' }}>
              <b>{compact(c.amount)}</b>
            </span>
          </span>
          <span className="hm-logo-slot"><CompanyMark name={c.name} /></span>
        </button>
      ))}
    </div>
  );
}

function amountTooltip(r: Report) {
  if (r.currency === 'USD') {
    if (r.amountUsd != null) {
      return r.amount != null
        ? `${usdMoney(r.amountUsd)} (equiv. ${money(r.amount)})`
        : usdMoney(r.amountUsd);
    }
    return 'Cotización en dólares';
  }
  return r.amount == null ? undefined : money(r.amount);
}

function Amount({ r }: { r: Report }) {
  if (r.currency === 'USD') {
    if (r.amountUsd != null) {
      return <span className="hm-usd">{usdMoney(r.amountUsd)}</span>;
    }
    return <>{r.amountPending ? <i className="hm-loading" aria-label="Leyendo monto" /> : 'US$ —'}</>;
  }
  if (r.amount == null) return <>{r.amountPending ? <i className="hm-loading" aria-label="Leyendo monto" /> : '—'}</>;
  return <span>{money(r.amount)}</span>;
}

function Records({ rows }: { rows: Report[] }) {
  return (
    <table className="hm-list">
      <thead>
        <tr>
          <th>Código</th>
          <th>Cliente</th>
          <th>Descripción</th>
          <th>Solicitante</th>
          <th>Registro</th>
          <th className="hm-num">Monto</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => {
          const client = clientLabel(r.client);
          return (
            <tr key={r.code}>
              <td title={r.code}>{r.code}</td>
              <td title={r.client.toLocaleUpperCase('es-PE')}>
                <span className="hm-clamp-2 hm-client-name">{client}</span>
              </td>
              <td title={r.subject}>
                <span className="hm-clamp-3">{r.subject || '—'}</span>
              </td>
              <td title={[r.requester, r.area, r.payment].filter(Boolean).join(' · ')}>
                <span className="hm-clamp-2">{r.requester || '—'}</span>
              </td>
              <td title={r.date}>{r.date.split(' ')[0]}</td>
              <td className="hm-num" title={amountTooltip(r)}><Amount r={r} /></td>
              <td><span data-status={r.state}>{titles[r.state] ?? r.state}</span></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Details({ detail, rows, close, busy, error, refresh }: {
  detail: Detail; rows: Report[]; close: () => void; busy: boolean; error: string; refresh: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const size = 10;
  const term = normalizeText(query.trim());
  const result = rows.filter(r =>
    (!detail.state || r.state === detail.state) &&
    (detail.client == null || r.clientKey === detail.client) &&
    (!term || normalizeText([r.code, r.client, r.subject, r.requester ?? '', r.area ?? '', r.date, titles[r.state] ?? r.state].join(' ')).includes(term)),
  );
  const sum = result.reduce((s, r) => s + (r.state === 'ANULADO' && detail.state !== 'ANULADO' ? 0 : r.amount ?? 0), 0);
  const offset = Math.min(page, Math.max(0, Math.ceil(result.length / size) - 1)) * size;
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="hm-dialog light-scroll" onClose={close} aria-label={detail.title}>
      <div className="hm-row">
        <h2>{detail.title}<small>{compact(sum)}</small></h2>
        <div className="hm-actions">
          <button type="button" aria-label="Actualizar historial" disabled={busy} onClick={refresh}>
            <RefreshCw size={17} className={busy ? 'animate-spin' : ''} />
          </button>
          <button type="button" aria-label="Cerrar detalle" onClick={() => ref.current?.close()}><X size={19} /></button>
        </div>
      </div>
      {error && <p className="hm-alert" role="alert">{error}</p>}
      <label>
        <Search size={18} />
        <input
          placeholder="Buscar"
          aria-label="Buscar cotizaciones"
          value={query}
          onChange={e => { setQuery(e.target.value); setPage(0); }}
        />
      </label>
      {result.length ? (
        <Records rows={result.slice(offset, offset + size)} />
      ) : (
        <p className="hm-empty" role="status">{busy ? 'Consultando historial…' : detail.companyId && !rows.length ? 'Sin cotizaciones en el historial disponible.' : 'Sin resultados.'}</p>
      )}
      <div className="hm-pager">
        {result.length ? `${offset + 1} – ${Math.min(result.length, offset + size)} de ${formatCount(result.length)}` : '0 registros'}
        <button type="button" disabled={!offset} aria-label="Anterior" onClick={() => setPage(offset / size - 1)}><ChevronLeft size={17} /></button>
        <button type="button" disabled={offset + size >= result.length} aria-label="Siguiente" onClick={() => setPage(offset / size + 1)}><ChevronRight size={17} /></button>
      </div>
    </dialog>
  );
}

function ErpSetup({ close, connected }: { close: () => void; connected: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const api = window.electronAPI?.quotes;
    if (!api || saving) return;
    setSaving(true);
    setError('');
    try {
      await api.configure(user, password);
      setPassword('');
      connected();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'No se pudo configurar el ERP.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <dialog className="hm-dialog hm-erp-setup" ref={dialog} onClose={close}
      onCancel={event => { if (saving) event.preventDefault(); }} aria-label="Conectar al ERP">
      <form onSubmit={submit}>
        <h2>Conectar al ERP</h2>
        <p>Ingresa tus credenciales del ERP. Windows las protegerá para tu usuario.</p>
        <label>Usuario<input required autoComplete="username" value={user} onChange={e => setUser(e.target.value)} /></label>
        <label>Clave<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="hm-actions">
          <button type="button" disabled={saving} onClick={() => dialog.current?.close()}>Cancelar</button>
          <button type="submit" disabled={saving || !user.trim() || !password}>{saving ? 'Conectando…' : 'Conectar'}</button>
        </div>
      </form>
    </dialog>
  );
}

function CompanySearch({
  companies,
  selected,
  onSelect,
  onClear,
}: {
  companies: { id: string; name: string; label: string; ruc?: string }[];
  selected?: { id: string; label: string };
  onSelect: (company: { id: string; name: string; label: string; ruc?: string }) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const expanded = open || !!selected;
  const term = normalize(query);
  const matches = companies.filter(company => !term ||
    [company.label, company.name, company.ruc ?? ''].some(value => normalize(value).includes(term))).slice(0, 8);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="hm-company-search" data-open={expanded} ref={wrap}>
      {!expanded ? (
        <button type="button" className="hm-search-toggle" aria-label="Buscar empresa" title="Buscar empresa"
          onClick={() => setOpen(true)}>
          <Search size={16} />
        </button>
      ) : (
        <>
          <Search size={16} aria-hidden="true" />
          {selected && !open ? (
            <button type="button" className="hm-search-selected" onClick={() => setOpen(true)}>
              {selected.label}
            </button>
          ) : (
            <input
              ref={input}
              type="search"
              value={query}
              placeholder="Buscar empresa"
              aria-label="Buscar empresa"
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  setOpen(false);
                  setQuery('');
                }
                if (event.key === 'Enter' && matches[0]) {
                  event.preventDefault();
                  onSelect(matches[0]);
                  setQuery('');
                  setOpen(false);
                }
              }}
            />
          )}
          <button type="button" className="hm-search-clear" aria-label="Quitar filtro de empresa"
            onClick={() => { setQuery(''); setOpen(false); onClear(); }}>
            <X size={15} />
          </button>
        </>
      )}
      {open && (
        <ul className="hm-search-menu" role="listbox" aria-label="Empresas">
          {matches.length ? matches.map(company => (
            <li key={company.id} role="presentation">
              <button type="button" role="option" aria-selected={selected?.id === company.id}
                onClick={() => { onSelect(company); setQuery(''); setOpen(false); }}>
                <span>{company.label}</span>
                {company.ruc && <small>{company.ruc}</small>}
              </button>
            </li>
          )) : <li className="hm-search-empty">Sin coincidencias</li>}
        </ul>
      )}
    </div>
  );
}

export function HomeFinanceDashboard({ firstName }: { firstName: string }) {
  const { snapshot, error, busy, refresh } = useReports();
  const [period, setPeriod] = useState<Period>('Este año');
  const [stateFilter, setStateFilter] = useState<StateFilter>('TODOS');
  const [detail, setDetail] = useState<Detail>();
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [showErpSetup, setShowErpSetup] = useState(false);
  useEffect(() => {
    if (error.includes('Falta configurar el acceso al ERP')) setShowErpSetup(true);
  }, [error]);
  const [visibleRows, setVisibleRows] = useState(5);
  const [company, setCompany] = useState<{ id: string; name: string; label: string; ruc?: string }>();

  const portfolio = useMemo(() => buildPortfolio(snapshot?.rows ?? []), [snapshot]);
  const scopedRows = useMemo(() => {
    const rows = snapshot?.rows ?? [];
    if (!company) return rows;
    return rows.filter(row => portfolio.ids.get(row) === company.id);
  }, [snapshot, portfolio, company]);
  const data = useMemo(
    () => snapshot && summarize(scopedRows, period, snapshot.at, stateFilter),
    [snapshot, scopedRows, period, stateFilter],
  );
  const loadingAmounts = !!data?.pending;
  const activeYear = (snapshot?.at ?? new Date()).getFullYear();
  const periodOptions = useMemo(() => periods.map(id => ({
    id,
    label: id === 'Este año' ? `Año ${activeYear}` : id,
  })), [activeYear]);

  const cards: { title: string; value: string; full?: string; open: Detail | 'portfolio' }[] = [
    {
      title: 'Monto cotizado',
      value: data ? compact(data.amount) : '—',
      full: data ? money(data.amount) : undefined,
      open: { title: 'Cotizaciones del período' },
    },
    {
      title: 'Monto aprobado',
      value: data ? compact(data.approved) : '—',
      full: data ? money(data.approved) : undefined,
      open: { title: 'Aprobadas', state: 'APROBADO' },
    },
    {
      title: countTitles[stateFilter],
      value: data ? formatCount(data.filtered.length) : '—',
      open: {
        title: countTitles[stateFilter],
        state: stateFilter === 'TODOS' ? undefined : stateFilter,
      },
    },
    {
      title: 'Cartera de clientes',
      value: formatCount(company ? 1 : portfolio.entries.length),
      open: 'portfolio',
    },
  ];

  const handlePeriodChange = useCallback((next: Period) => {
    setPeriod(next);
    setVisibleRows(5);
  }, []);

  const handleStateChange = useCallback((next: StateFilter) => {
    setStateFilter(next);
    setVisibleRows(5);
  }, []);

  return (
    <section className="hm" aria-label="Inicio" aria-busy={busy}>
      <div className="hm-row hm-top">
        <h1>
          <span>Bienvenido de Nuevo{firstName && `, ${firstName === 'Jose' ? 'José' : firstName}`}!</span>
        </h1>
        <div className="hm-actions">
          <DashboardSelect
            value={stateFilter}
            options={stateFilters}
            label="Filtrar por estado"
            icon={<ListFilter size={16} aria-hidden="true" />}
            onChange={handleStateChange}
          />
          <DashboardSelect
            value={period}
            options={periodOptions}
            label="Período"
            icon={<CalendarDays size={16} aria-hidden="true" />}
            onChange={handlePeriodChange}
          />

          <CompanySearch
            companies={portfolio.entries}
            selected={company}
            onSelect={next => { setCompany(next); setVisibleRows(5); }}
            onClear={() => { setCompany(undefined); setVisibleRows(5); }}
          />
        </div>
      </div>

      {error && <div role="alert" className="hm-alert"><WifiOff size={19} />{error}
        {error.includes('Falta configurar el acceso al ERP') && (
          <button type="button" onClick={() => setShowErpSetup(true)}>Configurar acceso</button>
        )}
      </div>}
      {showErpSetup && <ErpSetup close={() => setShowErpSetup(false)} connected={() => void refresh()} />}

      <div className="hm-metrics">
        {cards.map(card => (
          <button
            type="button"
            className="hm-metric"
            key={card.title}
            disabled={!data && card.open !== 'portfolio'}
            onClick={() => card.open === 'portfolio' ? setShowPortfolio(true) : setDetail(card.open)}
            title={card.full}
          >
            <span>
              {card.title}
              <motion.b
                key={`${card.title}-${card.value}`}
                initial={{ opacity: snapshot?.version ? 0.55 : 1, y: snapshot?.version ? 3 : 0 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                data-loading={card.full ? (loadingAmounts || (!data && busy)) : undefined}
              >
                {card.value}
              </motion.b>
            </span>
          </button>
        ))}
      </div>

      <div className="hm-analytics">
        <section className="hm-card hm-amounts">
          <div className="hm-row">
            <h2>Monto por {data?.frequency ?? 'mes'}</h2>
            <div className="hm-legend">
              <span><i />{stateFilter === 'ANULADO' ? 'Anulado' : stateFilter === 'EMITIDO' ? 'Emitido' : 'Cotizado'}</span>
              {stateFilter !== 'ANULADO' && stateFilter !== 'EMITIDO' && <span><i data-approved />Aprobado</span>}
            </div>
          </div>
          {!data && busy ? (
            <div className="hm-chart-empty" role="status"><span className="hm-sync-pulse" aria-hidden="true" /></div>
          ) : data?.filtered.length ? (
            <AmountChart buckets={data.buckets} partial={data.partial} stateFilter={stateFilter} />
          ) : (
            <p className="hm-empty">Sin cotizaciones.</p>
          )}
        </section>
        <section className="hm-card hm-states">
          <div className="hm-row"><h2>Estados</h2></div>
          {!data && busy ? (
            <div className="hm-chart-empty" role="status"><span className="hm-sync-pulse" aria-hidden="true" /></div>
          ) : data?.periodRows.length ? (
            <StateDonut key={period} data={data} open={setDetail} />
          ) : (
            <p className="hm-empty">Sin cotizaciones.</p>
          )}
        </section>
      </div>

      <div className="hm-analytics hm-analytics-alt">
        <section className="hm-card hm-ranking">
          <div className="hm-row"><h2>Monto por empresa</h2></div>
          {!data && busy ? (
            <div className="hm-chart-empty" role="status"><span className="hm-sync-pulse" aria-hidden="true" /></div>
          ) : data ? (
            <CompanyRanking clients={data.byAmount} open={setDetail} />
          ) : (
            <p className="hm-empty">Sin montos en este período.</p>
          )}
        </section>
        <section className="hm-card hm-trend">
          <div className="hm-row"><h2>Cotizaciones por {data?.frequency ?? 'mes'}</h2></div>
          {!data && busy ? (
            <div className="hm-chart-empty" role="status"><span className="hm-sync-pulse" aria-hidden="true" /></div>
          ) : data?.filtered.length ? (
            <CountChart buckets={data.buckets} partial={data.partial} />
          ) : (
            <p className="hm-empty">Sin cotizaciones.</p>
          )}
        </section>
      </div>

      <section className="hm-card hm-recent" aria-label="Últimas cotizaciones">
        {!data && busy ? (
          <div className="hm-table-empty" role="status">
            <span className="hm-sync-pulse" aria-hidden="true" />
            <span>Consultando el ERP…</span>
          </div>
        ) : data?.filtered.length ? (
          <>
            <motion.div
              key={`${period}-${stateFilter}-${snapshot?.version ?? 0}`}
              initial={{ opacity: 0.72 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="hm-table-wrap light-scroll"
              id="hm-recent-records"
            >
              <Records rows={data.filtered.slice(0, visibleRows)} />
            </motion.div>
            {data.filtered.length > 5 && (
              <div className="hm-recent-more">
                {visibleRows < data.filtered.length && (
                  <button
                    type="button"
                    className="hm-more-btn"
                    aria-expanded={visibleRows > 5}
                    aria-controls="hm-recent-records"
                    onClick={() => setVisibleRows(n => Math.min(n + 5, data.filtered.length))}
                  >
                    Ver más
                  </button>
                )}
                {visibleRows > 5 && (
                  <button type="button" className="hm-more-btn" onClick={() => setVisibleRows(5)}>
                    Ver menos
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="hm-empty">{error ? 'Sin datos guardados todavía.' : 'Sin registros.'}</p>
        )}
      </section>

      {showPortfolio && (
        <CompanyPortfolio
          entries={portfolio.entries}
          close={() => setShowPortfolio(false)}
          select={company => {
            setShowPortfolio(false);
            setDetail({ title: company.label, companyId: company.id });
            if (!snapshot || Date.now() - snapshot.at.getTime() > 60000) void refresh();
          }}
        />
      )}
      {detail && (
        <Details
          detail={detail}
          close={() => setDetail(undefined)}
          busy={busy}
          error={error}
          refresh={() => void refresh()}
          rows={detail.companyId
            ? (snapshot?.rows ?? []).filter(row => portfolio.ids.get(row) === detail.companyId)
            : data?.periodRows ?? []}
        />
      )}
    </section>
  );
}
