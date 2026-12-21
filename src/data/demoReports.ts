import type { QuoteReport } from '../quotes';

const companies = ['Gloria', 'Kallpa', 'Pamolsa', 'Maq-Center', 'Dimerc Perú', 'Codiza'];
const services = ['Alquiler de excavadora', 'Transporte de maquinaria', 'Nivelación de terreno', 'Mantenimiento preventivo'];
const requesters = ['Valeria Ríos', 'Mateo Prado', 'Camila Vega', 'Leo Santos'];

const demoTasks = [
  ['Operación de excavadora hidráulica', 'Operador de maquinaria pesada', 'Abastecimiento de combustible'],
  ['Traslado en cama baja', 'Maniobras de carga y descarga', 'Aseguramiento de la maquinaria'],
  ['Corte y nivelación de terreno', 'Compactación de la superficie', 'Control de niveles'],
  ['Servicio de mantenimiento preventivo', 'Cambio de filtros y lubricantes', 'Pruebas de funcionamiento'],
];

// Solo se usa con los registros DEMO del historial sin conexión.
export function demoQuoteDetail(report: QuoteReport): QuoteReport {
  const service = services.indexOf(report.subject);
  const tasks = demoTasks[service];
  const amount = report.amount!;
  const items: [string, string, string, number, number][] = [
    ['Trabajos preliminares', 'Inspección del área de trabajo', 'GLB', 1, 5],
    ['Trabajos preliminares', 'Movilización de equipos y herramientas', 'GLB', 1, 10],
    [report.subject, tasks[0], 'H', 4, 40],
    [report.subject, tasks[1], 'UND', 2, 20],
    [report.subject, tasks[2], 'GLB', 1, 15],
    ['Cierre del servicio', 'Desmovilización y limpieza del área', 'GLB', 1, 10],
  ];
  return {
    ...report,
    area: ['Maquinaria', 'Logística', 'Obras civiles', 'Mantenimiento'][service],
    payment: service % 2 ? 'Crédito a 30 días' : 'Contado',
    lines: items.map(([agrupador, descripcion, um, qty, percent], i) => ({
      codigo: `SRV-0${service + 1}0${i + 1}`, agrupador, descripcion, um, cantidad: String(qty),
      precio: (amount * percent / (100 * qty)).toFixed(2), subtotal: (amount * percent / 100).toFixed(2),
    })),
  };
}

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
