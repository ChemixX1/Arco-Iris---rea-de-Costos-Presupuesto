import type { QuoteReport } from '../quotes';

const companies = ['Gloria', 'Kallpa', 'Pamolsa', 'Maq-Center', 'Dimerc Perú', 'Codiza'];
const services = ['Alquiler de excavadora', 'Transporte de maquinaria', 'Nivelación de terreno', 'Mantenimiento preventivo'];
const requesters = ['Valeria Ríos', 'Mateo Prado', 'Camila Vega', 'Leo Santos'];

export function demoReports(now: Date, limit = Infinity): QuoteReport[] {
  const rows: QuoteReport[] = [];
  const date = new Date(now);
  // La misma fecha siempre produce los mismos registros al cambiar de período.
  for (let day = 0; day < 366 && rows.length < limit; day++, date.setDate(date.getDate() - 1)) {
    const seed = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    const count = 1 + (seed * 17 % 7) % 3 + Math.round(1 + Math.sin(seed / 19));
    for (let i = 0; i < count && rows.length < limit; i++) {
      const id = seed * 10 + i;
      const client = (seed + i * 5) % companies.length;
      const status = id * 7 % 13;
      rows.push({
        code: 'DEMO-' + id,
        date: date.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        clientKey: 'demo-' + client,
        client: companies[client],
        subject: services[(seed + i) % services.length],
        requester: requesters[(seed + i * 3) % requesters.length],
        state: status < 6 ? 'APROBADO' : status < 12 ? 'EMITIDO' : 'ANULADO',
        amount: 850 + (id * 7919 % 1200) * (7 - client),
        currency: 'PEN',
      });
    }
  }
  return rows;
}
