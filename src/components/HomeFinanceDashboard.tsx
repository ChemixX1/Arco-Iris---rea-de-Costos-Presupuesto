import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Search, WifiOff, X } from 'lucide-react';
import { findPartner, isGloria } from '../data/partners';
import { demoReports } from '../data/demoReports';
import { getCompanyLogo } from './formats/companyLogos';
import { parseReports, periods, summarize, type Bucket, type Client, type Period, type Report } from './homeMetrics';
import '@fontsource/anta/400.css';
import '@fontsource/russo-one/latin-400.css';
import './homeDashboard.css';
import { buildPortfolio, CompanyPortfolio } from './CompanyPortfolio';

type Snapshot = { rows: Report[]; at: Date };
type Detail = { title: string; state?: string; client?: string; companyId?: string };
type Summary = ReturnType<typeof summarize>;
const updateMs = 5 * 60 * 1000;
const formatCount = (value: number) => value.toLocaleString('es-PE');
const titles: Record<string, string> = { EMITIDO: 'Emitida', APROBADO: 'Aprobada', ANULADO: 'Anulada' };
const stateOrder = [
  { state: 'APROBADO', label: 'Aprobadas', color: 'var(--chart-blue)' },
  { state: 'EMITIDO', label: 'Emitidas', color: 'var(--chart-light)' },
  { state: 'ANULADO', label: 'Anuladas', color: '#c9cfd9' },
];

export const money = (n: number) => 'S/ ' + n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function short(n: number) {
  if (n >= 1e6) return (n/1e6).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e8 ? 0 : 2 }) + ' M';
  if (n >= 1e3) return (n/1e3).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e5 ? 0 : 1 }) + ' mil';
  return n.toLocaleString('es-PE', { maximumFractionDigits: 0 });
}
const compact = (n: number) => 'S/ ' + short(n);

function useReports(demo: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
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
      const rows = parseReports(await api.history('dashboard'));
      if (mounted.current) {
        setSnapshot({ rows, at: new Date() });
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
    if (demo) {
      const at = new Date();
      setSnapshot({ at, rows: parseReports(demoReports(at)) });
      setBusy(false);
      return;
    }
    mounted.current = true;
    const resume = () => {
      if (!document.hidden && Date.now() - last.current >= 60000) void refresh();
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, updateMs);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      window.clearTimeout(follow.current);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [refresh, demo]);
  return { snapshot, busy, error, refresh };
}

function niceScale(peak: number, steps = 4) {
  const raw = Math.max(peak, 1) / steps;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const tick = [1, 2, 2.5, 5, 10].map(f => f * mag).find(t => t >= raw) ?? 10 * mag;
  return { tick, top: tick * steps };
}

function Axis({ top, tick, format }: { top: number; tick: number; format: (n: number) => string }) {
  return <>{[4,3,2,1,0].map(k => (
    <div key={k} className="hm-gridline" style={{ top: (100 - k*tick/top*100) + '%' }}><span>{format(tick*k)}</span></div>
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
    const prev = items[i-1];
    const dx = (p.x-prev.x)*.39;
    return d + ' C' + (prev.x+dx) + ' ' + prev.y + ' ' + (p.x-dx) + ' ' + p.y + ' ' + p.x + ' ' + p.y;
  }, '');
  const line = pathFor(points);
  return (
    <svg className={bars ? "hm-amount-curve" : undefined} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
      {!bars && <>
        <defs><linearGradient id="hm-blue-area" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--chart-blue)" stopOpacity=".24" /><stop offset="1" stopColor="var(--chart-blue)" stopOpacity="0" />
        </linearGradient></defs>
        <path d={line + ' L100 100 L0 100 Z'} fill="url(#hm-blue-area)" />
      </>}
      <g stroke="var(--chart-blue)" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d={partial ? pathFor(points.slice(0,-1)) : line} vectorEffect="non-scaling-stroke" />
        {partial && <path d={pathFor(points.slice(-2))} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />}
      </g>
    </svg>
  );
}

function AmountChart({ buckets, partial }: { buckets: Bucket[]; partial: boolean }) {
  const [active, setActive] = useState<number>();
  const { tick, top } = niceScale(Math.max(...buckets.map(b => b.amount)));
  const points = buckets.map((b, i) => ({
    x: (i + .5) * 100 / buckets.length, y: 100 - 100 * b.amount / top,
  }));
  const spacing = buckets.some(b => b.label.includes(' ')) ? Math.ceil(buckets.length / 7) : 1;
  return (
    <div className="hm-chart hm-columns" role="group" aria-label="Monto cotizado por período">
      <Axis top={top} tick={tick} format={short} />
      <ChartCurve points={points} partial={partial} bars />
      <div className="hm-cols">
        {buckets.map((b, i) => (
          <div key={b.title} className="hm-col" tabIndex={0} role="img"
            aria-label={`${b.title}: ${money(b.amount)}, aprobado ${money(b.approved)}`}
            onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(undefined)}
            onFocus={() => setActive(i)} onBlur={() => setActive(undefined)} data-active={active === i}>
            <i style={{ height: 100*b.amount/top + '%' }}>
              <i style={{ height: b.amount ? 100*b.approved/b.amount + '%' : 0 }} />
            </i>
            {points.length > 1 && <em className="hm-amount-point" style={{ top: points[i].y + "%" }} />}
            {(i === buckets.length - 1 || (i % spacing === 0 && i + spacing < buckets.length)) && <span>{b.label}</span>}
            {active === i && (
              <b className={i > buckets.length*.75 ? 'end' : i < buckets.length*.25 ? 'start' : ''}
                style={{ bottom: Math.min(100*b.amount/top, 82) + '%' }}>
                <strong>{b.title}</strong>
                <span><em />Cotizado {money(b.amount)}</span>
                <span><em data-approved />Aprobado {money(b.approved)}</span>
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
  const points = buckets.map((b,i) => ({
    ...b, x: buckets.length === 1 ? 50 : i*100/(buckets.length-1), y: 100 - 100*b.count/top,
  }));
  const spacing = Math.ceil(points.length/8);
  return (
    <div className="hm-chart" role="group" aria-label="Cantidad de cotizaciones por período">
      <Axis top={top} tick={tick} format={n => formatCount(Math.round(n))} />
      <ChartCurve points={points} partial={partial} />
      {points.map((p,i) => (
        <div key={p.title} className="hm-point" style={{left:p.x+'%',width:Math.min(100,100/Math.max(points.length-1,1))+'%'}}
          onMouseEnter={()=>setActive(i)} onMouseLeave={()=>setActive(undefined)}
          onFocus={()=>setActive(i)} onBlur={()=>setActive(undefined)} tabIndex={0} role="img"
          aria-label={p.title + ', ' + p.count + ' cotizaciones'}>
          <i style={{top:p.y+'%'}} className={active === i || i === points.length-1 ? 'highlight' : ''} />
          {buckets.length <= 12 && active !== i && (
            <strong className="hm-count-label" style={{ top: p.y + '%' }}>{formatCount(p.count)}</strong>
          )}
          {(i === points.length-1 || (i%spacing === 0 && i+spacing <= points.length-1)) && <span>{p.label}</span>}
          {active === i && (
            <b className={p.x > 80 ? 'end' : p.x < 20 ? 'start' : ''} style={{top:p.y+'%'}}>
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
  const total = data.filtered.length;
  const cycle = stateOrder.length + 1;
  const index = step % cycle - 1;
  const active = hovered ?? focused ?? stateOrder[index]?.state;
  const before = stateOrder.slice(0, Math.max(0, index)).reduce(
    (sum, item) => sum + (data.states.get(item.state) ?? 0), 0
  );
  const center = index < 0 ? 0 : before + (data.states.get(stateOrder[index].state) ?? 0) / 2;
  const angle = -360 * (Math.floor(step / cycle) + center / total);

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
      <button type="button" className="hm-donut-center" disabled={!!reducedMotion}
        title={paused ? 'Reanudar rotación' : 'Pausar rotación'}
        onClick={() => setPaused(value => !value)}>
        <b key={active}>{formatCount(shown ? data.states.get(shown.state) ?? 0 : total)}</b>
        <span>{shown ? shown.label : 'Cotizaciones'}</span>
      </button>
      <ul>
        {stateOrder.map(s => {
          const n = data.states.get(s.state) ?? 0;
          return (
            <li key={s.state}>
              <button onFocus={() => setFocused(s.state)} onBlur={() => setFocused(undefined)}
                onMouseEnter={() => setHovered(s.state)} onMouseLeave={() => setHovered(undefined)}
                onClick={() => open({ title: s.label, state: s.state })}>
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
  return findPartner(name)?.label ?? name.replace(/\s+S\.?\s*A\.?\s*(?:A\.?|C\.?)?$/i,'');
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

function Amount({ r }: { r: Report }) {
  if (r.amount == null) return <>{r.amountPending ? <i className="hm-loading" aria-label="Leyendo monto" /> : '—'}</>;
  return <span title={r.currency === 'USD' ? 'Cotización en dólares (monto en soles)' : undefined}>
    {money(r.amount)}{r.currency === 'USD' && <sup>US$</sup>}
  </span>;
}

function Records({ rows }: { rows: Report[] }) {
  return (
    <table className="hm-list">
      <thead><tr>
        <th>Código</th><th>Cliente</th><th>Descripción</th><th>Solicitante</th><th>Registro</th><th className="hm-num">Monto</th><th>Estado</th>
      </tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.code}>
          <td title={r.code}>{r.code}</td>
          <td title={r.client}>{clientLabel(r.client)}</td>
          <td title={r.subject}>{r.subject || '—'}</td>
          <td title={[r.requester, r.area, r.payment].filter(Boolean).join(' · ')}>{r.requester || '—'}</td>
          <td title={r.date}>{r.date.split(' ')[0]}</td>
          <td className="hm-num" title={r.amount == null ? undefined : money(r.amount)}><Amount r={r} /></td>
          <td><span data-status={r.state}>{titles[r.state] ?? r.state}</span></td>
        </tr>
      ))}</tbody>
    </table>
  );
}

function Details({ detail, rows, close }: { detail: Detail; rows: Report[]; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const size = 10;
  const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const term = normalize(query.trim());
  const result = rows.filter(r => (!detail.state || r.state === detail.state) &&
    (detail.client == null || r.clientKey === detail.client) &&
    (!term || normalize([r.code, r.client, r.subject, r.requester ?? '', r.area ?? '', r.date, titles[r.state] ?? r.state].join(' ')).includes(term)));
  const sum = result.reduce((s, r) => s + (r.state === 'ANULADO' ? 0 : r.amount ?? 0), 0);
  const offset = Math.min(page, Math.max(0, Math.ceil(result.length / size)-1)) * size;
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="hm-dialog light-scroll" onClose={close} aria-label={detail.title}>
      <div className="hm-row"><h2>{detail.title}<small>{compact(sum)}</small></h2>
        <button aria-label="Cerrar detalle" onClick={()=>ref.current?.close()}><X size={19}/></button></div>
      <label><Search size={18}/><input placeholder="Buscar" aria-label="Buscar cotizaciones"
        value={query} onChange={e=>{setQuery(e.target.value); setPage(0);}} /></label>
      {result.length ? <Records rows={result.slice(offset,offset+size)}/> : (
        <p className="hm-empty">{detail.companyId && !rows.length ? 'Sin cotizaciones en este período.' : 'Sin resultados.'}</p>
      )}
      <div className="hm-pager">
        {result.length ? (offset+1)+' – '+Math.min(result.length,offset+size)+' de '+formatCount(result.length) : '0 registros'}
        <button disabled={!offset} aria-label="Anterior" onClick={()=>setPage(offset/size-1)}><ChevronLeft size={17}/></button>
        <button disabled={offset+size>=result.length} aria-label="Siguiente" onClick={()=>setPage(offset/size+1)}><ChevronRight size={17}/></button>
      </div>
    </dialog>
  );
}

function localGreeting() {
  const hour = new Date().getHours();
  if (hour < 5 || hour >= 18) return 'Buenas noches';
  return hour < 12 ? 'Buenos días' : 'Buenas tardes';
}

function Greeting({ firstName }: { firstName: string }) {
  const [greeting, setGreeting] = useState(localGreeting);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      setGreeting(localGreeting());
      const nextHour = new Date();
      nextHour.setMinutes(60, 0, 0);
      timer = window.setTimeout(refresh, nextHour.getTime() - Date.now());
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return <h1>¡{greeting}, {firstName}!</h1>;
}

export function HomeFinanceDashboard({ firstName }: { firstName: string }) {
  const [demo, setDemo] = useState(true);
  return <Dashboard firstName={firstName} key={String(demo)} demo={demo} switchSource={() => setDemo(value => !value)} />;
}

function Dashboard({ firstName, demo, switchSource }: { firstName: string; demo: boolean; switchSource: () => void }) {
  const { snapshot, error, busy, refresh } = useReports(demo);
  const [period, setPeriod] = useState<Period>(demo ? 'Últimos 12 meses' : 'Este año');
  const [detail, setDetail] = useState<Detail>();
  const [showPortfolio, setShowPortfolio] = useState(false);
  const portfolio = useMemo(() => buildPortfolio(snapshot?.rows ?? []), [snapshot]);
  const data = useMemo(() => snapshot && summarize(snapshot.rows, period, snapshot.at), [snapshot, period]);
  const time = snapshot?.at.toLocaleTimeString('es-PE', {hour:'2-digit',minute:'2-digit', hourCycle:'h23'});
  const loadingAmounts = !!data?.pending;
  const cards: { title: string; value: string; full?: string; open: Detail | 'portfolio' }[] = data ? [
    { title: 'Monto cotizado', value: compact(data.amount), full: money(data.amount), open: { title: 'Cotizaciones del período' } },
    { title: 'Monto aprobado', value: compact(data.approved), full: money(data.approved), open: { title: 'Aprobadas', state: 'APROBADO' } },
    { title: 'Cotizaciones', value: formatCount(data.filtered.length), open: { title: 'Cotizaciones del período' } },
    {
      title: 'Cartera de clientes',
      value: formatCount(portfolio.entries.length),
      open: 'portfolio',
    },
  ] : [];
  return (
    <section className="hm" aria-label="Inicio" aria-busy={busy}>
      <div className="hm-row hm-top">
        <div>
          <Greeting firstName={firstName} />
          {!demo && (
            <p className="hm-sync" role="status" data-error={!!error} data-busy={busy}
              title={error ? 'Sin conexión al ERP' : time ? 'Actualizado a las ' + time : 'Consultando el ERP'}>
              <i />ERP {time}
              {loadingAmounts && <span>Montos {formatCount(data.filtered.length - data.pending)}/{formatCount(data.filtered.length)}</span>}
            </p>
          )}
        </div>
        <div className="hm-actions">
          {demo ? (
            <button className="hm-select px-4" onClick={switchSource} title="Cambiar de datos ficticios al ERP">
              Consultar ERP
            </button>
          ) : (
            <button className="hm-select px-3" onClick={switchSource} aria-label="Volver a datos de ejemplo" title="Volver a datos de ejemplo">
              <ArrowLeft size={16} />
            </button>
          )}
          <label className="hm-select hm-period">
            <CalendarDays size={16} aria-hidden="true" />
            <select aria-label="Período" value={period} onChange={e=>setPeriod(e.target.value as Period)}>
              {periods.map(p=><option key={p} value={p}>{p === 'Este año' ? 'Año ' + (snapshot?.at ?? new Date()).getFullYear() : p}</option>)}
            </select>
            <ChevronDown size={15} />
          </label>
          {!demo && <button className="hm-refresh" onClick={refresh} disabled={busy} aria-label="Actualizar" title="Actualizar">
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          </button>}
        </div>
      </div>
      {error && <div role="alert" className="hm-alert"><WifiOff size={19}/>{error}</div>}
      {!data && busy && <div className="hm-pending"><RefreshCw className="animate-spin" size={20}/></div>}
      {data && <>
        <div className="hm-metrics">
          {cards.map(card => (
            <button className="hm-metric" key={card.title} onClick={() => card.open === 'portfolio' ? setShowPortfolio(true) : setDetail(card.open)} title={card.full}>
              <span>{card.title}<b data-loading={card.full ? loadingAmounts : undefined}>{card.value}</b></span>
            </button>
          ))}
        </div>
        <div className="hm-analytics">
          <section className="hm-card hm-amounts">
            <div className="hm-row"><h2>Monto por {data.frequency}</h2>
              <div className="hm-legend"><span><i />Cotizado</span><span><i data-approved />Aprobado</span>
              </div>
            </div>
            {data.filtered.length ? <AmountChart buckets={data.buckets} partial={data.partial} /> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
          <section className="hm-card hm-states">
            <div className="hm-row"><h2>Estados</h2></div>
            {data.filtered.length ? <StateDonut key={period} data={data} open={setDetail} /> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
        </div>
        <div className="hm-analytics hm-analytics-alt">
          <section className="hm-card hm-ranking">
            <div className="hm-row"><h2>Monto por empresa</h2></div>
            <CompanyRanking clients={data.byAmount} open={setDetail} />
          </section>
          <section className="hm-card hm-trend">
            <div className="hm-row"><h2>Cotizaciones por {data.frequency}</h2></div>
            {data.filtered.length ? <CountChart buckets={data.buckets} partial={data.partial}/> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
        </div>
        <section className="hm-card hm-recent" aria-label="Últimas cotizaciones">
          {data.filtered.length ? <Records rows={data.filtered.slice(0,5)} /> : <p className="hm-empty">Sin registros.</p>}
        </section>
        {showPortfolio && <CompanyPortfolio entries={portfolio.entries} close={() => setShowPortfolio(false)}
          select={company => setDetail({ title: company.label, companyId: company.id })} />}
        {detail && <Details detail={detail} close={() => setDetail(undefined)}
          rows={detail.companyId ? data.filtered.filter(row => portfolio.ids.get(row) === detail.companyId) : data.filtered} />}
      </>}
    </section>
  );
}
