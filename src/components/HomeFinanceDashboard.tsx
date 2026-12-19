import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Search, WifiOff, X } from 'lucide-react';
import { findPartner } from '../data/partners';
import { getCompanyLogo } from './formats/companyLogos';
import { SolarIcon, type SolarName } from './SolarIcon';
import { parseReports, periods, summarize, type Bucket, type Client, type Period, type Report } from './homeMetrics';
import './homeDashboard.css';

type Snapshot = { rows: Report[]; at: Date };
type Detail = { title: string; state?: string; client?: string };
type Summary = ReturnType<typeof summarize>;
const updateMs = 5 * 60 * 1000;
const formatCount = (value: number) => value.toLocaleString('es-PE');
const titles: Record<string, string> = { EMITIDO: 'Emitida', APROBADO: 'Aprobada', ANULADO: 'Anulada' };
const stateOrder = [
  { state: 'APROBADO', label: 'Aprobadas', color: '#0451c0' },
  { state: 'EMITIDO', label: 'Emitidas', color: '#7aa9ec' },
  { state: 'ANULADO', label: 'Anuladas', color: '#c9cfd9' },
];

export const money = (n: number) => 'S/ ' + n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function short(n: number) {
  if (n >= 1e6) return (n/1e6).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e8 ? 0 : 2 }) + ' M';
  if (n >= 1e3) return (n/1e3).toLocaleString('es-PE', { maximumFractionDigits: n >= 1e5 ? 0 : 1 }) + ' mil';
  return n.toLocaleString('es-PE', { maximumFractionDigits: 0 });
}
const compact = (n: number) => 'S/ ' + short(n);

function useReports() {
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
  }, [refresh]);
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

function AmountChart({ buckets }: { buckets: Bucket[] }) {
  const [active, setActive] = useState<number>();
  const { tick, top } = niceScale(Math.max(...buckets.map(b => b.amount)));
  const dense = buckets.length > 16;
  return (
    <div className="hm-chart hm-columns" role="group" aria-label="Monto cotizado por período">
      <Axis top={top} tick={tick} format={short} />
      <div className="hm-cols" data-dense={dense}>
        {buckets.map((b, i) => (
          <div key={b.title} className="hm-col" tabIndex={0} role="img"
            aria-label={`${b.title}: ${money(b.amount)}, aprobado ${money(b.approved)}`}
            onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(undefined)}
            onFocus={() => setActive(i)} onBlur={() => setActive(undefined)} data-active={active === i}>
            <i style={{ height: 100*b.amount/top + '%' }}>
              <i style={{ height: b.amount ? 100*b.approved/b.amount + '%' : 0 }} />
            </i>
            {(!dense || i % Math.ceil(buckets.length/10) === 0 || i === buckets.length-1) && <span>{b.label}</span>}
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
  const pathFor = (items: typeof points) => items.reduce((d, p, i) => {
    if (!i) return 'M' + p.x + ' ' + p.y;
    const prev = items[i-1];
    const dx = (p.x-prev.x)*.39;
    return d + ' C' + (prev.x+dx) + ' ' + prev.y + ' ' + (p.x-dx) + ' ' + p.y + ' ' + p.x + ' ' + p.y;
  }, '');
  const line = pathFor(points);
  const spacing = Math.ceil(points.length/8);
  return (
    <div className="hm-chart" role="group" aria-label="Cantidad de cotizaciones por período">
      <Axis top={top} tick={tick} format={n => formatCount(Math.round(n))} />
      {points.length > 1 && (
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs><linearGradient id="hm-blue-area" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#126bdb" stopOpacity=".24" /><stop offset="1" stopColor="#126bdb" stopOpacity="0" />
          </linearGradient></defs>
          <path d={line + ' L100 100 L0 100 Z'} fill="url(#hm-blue-area)" />
          <g stroke="#0451c0" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d={partial ? pathFor(points.slice(0,-1)) : line} vectorEffect="non-scaling-stroke" />
            {partial && <path d={pathFor(points.slice(-2))} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />}
          </g>
        </svg>
      )}
      {points.map((p,i) => (
        <div key={p.title} className="hm-point" style={{left:p.x+'%',width:Math.min(100,100/Math.max(points.length-1,1))+'%'}}
          onMouseEnter={()=>setActive(i)} onMouseLeave={()=>setActive(undefined)}
          onFocus={()=>setActive(i)} onBlur={()=>setActive(undefined)} tabIndex={0} role="img"
          aria-label={p.title + ', ' + p.count + ' cotizaciones'}>
          <i style={{top:p.y+'%'}} className={active === i || i === points.length-1 ? 'highlight' : ''} />
          {(i === points.length-1 || (i%spacing === 0 && i+spacing <= points.length-1)) && <span>{p.label}</span>}
          {active === i && <b className={p.x > 80 ? 'end' : p.x < 20 ? 'start' : ''} style={{top:p.y+'%'}}>{p.title} · {p.count}</b>}
        </div>
      ))}
    </div>
  );
}

function StateDonut({ data, open }: { data: Summary; open: (d: Detail) => void }) {
  const [active, setActive] = useState<string>();
  const total = data.filtered.length;
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  const shown = stateOrder.find(s => s.state === active);
  return (
    <div className="hm-donut">
      <svg viewBox="0 0 100 100" role="img" aria-label="Cotizaciones por estado">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#eef3fb" strokeWidth="11" />
        {stateOrder.map(s => {
          const n = data.states.get(s.state) ?? 0;
          const len = total ? c * n / total : 0;
          const seg = <circle key={s.state} cx="50" cy="50" r={r} fill="none" stroke={s.color}
            strokeWidth={active === s.state ? 14 : 11} strokeDasharray={`${Math.max(len - (n < total ? 1.2 : 0), 0)} ${c}`}
            strokeDashoffset={-offset} transform="rotate(-90 50 50)"
            onMouseEnter={() => setActive(s.state)} onMouseLeave={() => setActive(undefined)} />;
          offset += len;
          return seg;
        })}
      </svg>
      <div className="hm-donut-center" aria-hidden="true">
        <b>{formatCount(shown ? data.states.get(shown.state) ?? 0 : total)}</b>
        <span>{shown ? shown.label : 'Cotizaciones'}</span>
      </div>
      <ul>
        {stateOrder.map(s => {
          const n = data.states.get(s.state) ?? 0;
          return (
            <li key={s.state}>
              <button onMouseEnter={() => setActive(s.state)} onMouseLeave={() => setActive(undefined)}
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
  if (logo) return <img className="hm-mark" src={logo} alt="" draggable={false} />;
  const initials = clientLabel(name).split(/\s+/).filter(w => /^[\p{L}\d]/u.test(w)).slice(0, 2).map(w => w[0]).join('');
  return <span className="hm-mark">{initials.toUpperCase()}</span>;
}

function CompanyBars({ clients, open }: { clients: Client[]; open: (d: Detail) => void }) {
  const top = clients.filter(c => c.amount > 0).slice(0, 6);
  const peak = top[0]?.amount || 1;
  if (!top.length) return <p className="hm-empty">Sin montos en este período.</p>;
  return (
    <div className="hm-bars">
      {top.map(c => (
        <button key={c.id} title={c.name} onClick={() => open({ title: c.name, client: c.id })}>
          <CompanyMark name={c.name} />
          <span>{clientLabel(c.name)}</span>
          <b>{compact(c.amount)}</b>
          <i><i style={{ width: 100*c.amount/peak + '%' }}><i style={{ width: c.amount ? 100*c.approved/c.amount + '%' : 0 }} /></i></i>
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
          <td>{r.code}</td>
          <td title={r.client}>{clientLabel(r.client)}</td>
          <td title={r.subject}>{r.subject || '—'}</td>
          <td title={[r.requester, r.area, r.payment].filter(Boolean).join(' · ')}>{r.requester || '—'}</td>
          <td title={r.date}>{r.date.split(' ')[0]}</td>
          <td className="hm-num"><Amount r={r} /></td>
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
      {result.length ? <Records rows={result.slice(offset,offset+size)}/> : <p className="hm-empty">Sin resultados.</p>}
      <div className="hm-pager">
        {result.length ? (offset+1)+' – '+Math.min(result.length,offset+size)+' de '+formatCount(result.length) : '0 registros'}
        <button disabled={!offset} aria-label="Anterior" onClick={()=>setPage(offset/size-1)}><ChevronLeft size={17}/></button>
        <button disabled={offset+size>=result.length} aria-label="Siguiente" onClick={()=>setPage(offset/size+1)}><ChevronRight size={17}/></button>
      </div>
    </dialog>
  );
}

export function HomeFinanceDashboard() {
  const { snapshot, error, busy, refresh } = useReports();
  const [period, setPeriod] = useState<Period>('Este año');
  const [detail, setDetail] = useState<Detail>();
  const data = useMemo(() => snapshot && summarize(snapshot.rows, period, snapshot.at), [snapshot, period]);
  const time = snapshot?.at.toLocaleTimeString('es-PE', {hour:'2-digit',minute:'2-digit', hourCycle:'h23'});
  const loadingAmounts = !!data?.pending;
  const cards: { title: string; value: string; full?: string; icon: SolarName; open: Detail }[] = data ? [
    { title: 'Monto cotizado', value: compact(data.amount), full: money(data.amount), icon: 'bill', open: { title: 'Cotizaciones del período' } },
    { title: 'Monto aprobado', value: compact(data.approved), full: money(data.approved), icon: 'approved', open: { title: 'Aprobadas', state: 'APROBADO' } },
    { title: 'Cotizaciones', value: formatCount(data.filtered.length), icon: 'all', open: { title: 'Cotizaciones del período' } },
    { title: 'Emitidas', value: formatCount(data.states.get('EMITIDO') ?? 0), icon: 'issued', open: { title: 'Emitidas', state: 'EMITIDO' } },
  ] : [];
  return (
    <section className="hm" aria-label="Inicio" aria-busy={busy}>
      <div className="hm-row hm-top">
        <p className="hm-sync" role="status" data-error={!!error} data-busy={busy}
          title={error ? 'Sin conexión al ERP' : time ? 'Actualizado a las ' + time : 'Consultando el ERP'}>
          <i />{time}
          {loadingAmounts && <span>Montos {formatCount(data.filtered.length - data.pending)}/{formatCount(data.filtered.length)}</span>}
        </p>
        <div className="hm-actions">
          <label className="hm-select">
            <select aria-label="Período" value={period} onChange={e=>setPeriod(e.target.value as Period)}>
              {periods.map(p=><option key={p} value={p}>{p === 'Este año' ? 'Año ' + (snapshot?.at ?? new Date()).getFullYear() : p}</option>)}
            </select>
            <ChevronDown size={15} />
          </label>
          <button className="hm-refresh" onClick={refresh} disabled={busy} aria-label="Actualizar" title="Actualizar">
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>
      {error && <div role="alert" className="hm-alert"><WifiOff size={19}/>{error}</div>}
      {!data && busy && <div className="hm-pending"><RefreshCw className="animate-spin" size={20}/></div>}
      {data && <>
        <div className="hm-metrics">
          {cards.map(card => (
            <button className="hm-metric" key={card.title} onClick={()=>setDetail(card.open)} title={card.full}>
              <span className="hm-symbol"><SolarIcon name={card.icon} size={24}/></span>
              <span>{card.title}<b data-loading={card.full ? loadingAmounts : undefined}>{card.value}</b></span>
            </button>
          ))}
        </div>
        <div className="hm-analytics">
          <section className="hm-card hm-amounts">
            <div className="hm-row"><h2>Monto por {data.frequency}</h2>
              <div className="hm-legend"><span><i />Cotizado</span><span><i data-approved />Aprobado</span></div>
            </div>
            {data.filtered.length ? <AmountChart buckets={data.buckets} /> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
          <section className="hm-card hm-states">
            <div className="hm-row"><h2>Estados</h2></div>
            {data.filtered.length ? <StateDonut data={data} open={setDetail} /> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
        </div>
        <div className="hm-analytics hm-analytics-alt">
          <section className="hm-card hm-ranking">
            <div className="hm-row"><h2>Monto por empresa</h2></div>
            <CompanyBars clients={data.byAmount} open={setDetail} />
          </section>
          <section className="hm-card hm-trend">
            <div className="hm-row"><h2>Cotizaciones por {data.frequency}</h2></div>
            {data.filtered.length ? <CountChart buckets={data.buckets} partial={data.partial}/> : <p className="hm-empty">Sin cotizaciones.</p>}
          </section>
        </div>
        <section className="hm-card hm-recent">
          <div className="hm-row">
            <h2>Últimas cotizaciones</h2>
            <button onClick={()=>setDetail({title:'Cotizaciones del período'})}>Ver todas <ArrowUpRight size={16}/></button>
          </div>
          {data.filtered.length ? <Records rows={data.filtered.slice(0,5)} /> : <p className="hm-empty">Sin registros.</p>}
        </section>
        {detail && <Details detail={detail} rows={data.filtered} close={()=>setDetail(undefined)}/>}
      </>}
    </section>
  );
}
