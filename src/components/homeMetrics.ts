import type { QuoteReport } from '../quotes';

export const periods = ['Este año', 'Últimos 12 meses', 'Últimos 90 días', 'Últimos 30 días', 'Este mes'] as const;
export type Period = typeof periods[number];
export type StateFilter = 'TODOS' | 'EMITIDO' | 'APROBADO' | 'ANULADO';
export type Report = QuoteReport & { dateKey: number; monthKey: number };
export type Bucket = { label: string; title: string; count: number; amount: number; approved: number };
export type Client = { id: string; name: string; count: number; amount: number; approved: number };

export const stateFilters: { id: StateFilter; label: string }[] = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'EMITIDO', label: 'Emitidos' },
  { id: 'APROBADO', label: 'Aprobados' },
  { id: 'ANULADO', label: 'Anulados' },
];

const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const shortMonths = months.map(month => month.slice(0, 3));
const day = 86400000;
const asDay = (y: number, m: number, d: number) => Date.UTC(y, m, d) / day;
const monthKey = (y: number, m: number) => 12 * y + m;

export function parseReports(rows: QuoteReport[]): Report[] {
  return rows.map(r => {
    const [d, m, y] = r.date.split(' ')[0].split('/').map(Number);
    const dateKey = asDay(y, m - 1, d);
    const date = new Date(dateKey * day);
    if (date.getUTCDate() !== d || date.getUTCMonth() !== m - 1 || date.getUTCFullYear() !== y) {
      throw new Error('El ERP devolvió una fecha de registro no válida.');
    }
    const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) ? r.amount : null;
    const amountUsd = typeof r.amountUsd === 'number' && Number.isFinite(r.amountUsd) ? r.amountUsd : null;
    const overhead = r.overheadPct ?? r.CostoIndirecto;
    const profit = r.profitPct ?? r.Utilidad;
    return {
      ...r, amount, amountUsd, state: r.state.trim().toUpperCase(), dateKey, monthKey: monthKey(y, m - 1),
      overheadPct: overhead == null || overhead === '' ? r.overheadPct : String(overhead),
      profitPct: profit == null || profit === '' ? r.profitPct : String(profit),
    };
  });
}

export function summarize(rows: Report[], period: Period, now: Date, stateFilter: StateFilter = 'TODOS') {
  const y = now.getFullYear(), m = now.getMonth();
  const today = asDay(y, m, now.getDate());
  const byMonth = period === 'Este año' || period === 'Últimos 12 meses';
  const first = period === 'Este año' ? asDay(y, 0, 1)
    : period === 'Últimos 12 meses' ? asDay(y, m - 11, 1)
    : period === 'Este mes' ? asDay(y, m, 1)
    : today - (period === 'Últimos 90 días' ? 89 : 29);
  const start = new Date(first * day);
  const firstMonth = monthKey(start.getUTCFullYear(), start.getUTCMonth());
  const step = period === 'Últimos 90 días' ? 7 : 1;
  const partial = byMonth && now.getDate() < new Date(y, m + 1, 0).getDate();
  const n = byMonth ? monthKey(y, m) - firstMonth + 1 : Math.ceil((today - first + 1) / step);
  const shortDate = (key: number) => {
    const dt = new Date(key * day);
    return dt.getUTCDate() + ' ' + shortMonths[dt.getUTCMonth()].toLowerCase();
  };
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => {
    const begin = first + i * step;
    const month = (firstMonth + i) % 12;
    const label = byMonth ? shortMonths[month] : shortDate(begin);
    const title = byMonth ? months[month] + ' ' + Math.floor((firstMonth + i) / 12)
      : step === 1 ? label : label + ' – ' + shortDate(Math.min(today, begin + step - 1));
    const ongoing = partial && i === n - 1;
    return { label, title: ongoing ? title + ' (al ' + now.getDate() + ')' : title, count: 0, amount: 0, approved: 0 };
  });

  const periodRows = rows.filter(r => r.dateKey >= first && r.dateKey <= today);
  const filtered = stateFilter === 'TODOS'
    ? periodRows
    : periodRows.filter(r => r.state === stateFilter);

  const states = new Map<string, number>();
  const stateAmounts = new Map<string, number>();
  let amount = 0, approved = 0, pending = 0;

  for (const r of periodRows) {
    const value = r.state === 'ANULADO' ? 0 : r.amount ?? 0;
    const won = r.state === 'APROBADO' ? value : 0;
    if (r.amountPending) pending++;
    amount += value;
    approved += won;
    states.set(r.state, (states.get(r.state) ?? 0) + 1);
    stateAmounts.set(r.state, (stateAmounts.get(r.state) ?? 0) + (r.amount ?? 0));
  }

  const clients = new Map<string, Client>();
  for (const r of filtered) {
    const i = byMonth ? r.monthKey - firstMonth : Math.floor((r.dateKey - first) / step);
    const value = stateFilter === 'ANULADO' ? (r.amount ?? 0) : (r.state === 'ANULADO' ? 0 : r.amount ?? 0);
    const won = r.state === 'APROBADO' ? (r.amount ?? 0) : 0;
    buckets[i].count++;
    buckets[i].amount += value;
    buckets[i].approved += won;
    if (r.clientKey == null) continue;
    const client = clients.get(r.clientKey) ?? { id: r.clientKey, name: r.client, count: 0, amount: 0, approved: 0 };
    client.count++;
    client.amount += value;
    client.approved += won;
    clients.set(r.clientKey, client);
  }

  const all = Array.from(clients.values());
  const ranking = [...all].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'));
  const byAmount = [...all].sort((a, b) => b.amount - a.amount || b.count - a.count);
  return {
    periodRows,
    filtered,
    states,
    stateAmounts,
    ranking,
    byAmount,
    buckets,
    partial,
    amount,
    approved,
    pending,
    frequency: byMonth ? 'mes' : step === 7 ? 'semana' : 'día',
  };
}
