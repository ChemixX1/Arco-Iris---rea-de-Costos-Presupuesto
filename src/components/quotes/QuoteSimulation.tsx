import { QuoteSend } from './QuoteSend';

// Temporal. Solo en desarrollo. Para volver al envío normal, establecer
// VITE_QUOTE_DEMO=false en .env.local y reiniciar Vite. Nunca se llama al ERP.
export function QuoteSimulation({ code, company = '', rate, close, start }: {
  code: string; company?: string; rate: string; close: () => void; start: () => void;
}) {
  return <QuoteSend inDollars={!!rate}
    data={{
      token: '', code, client: company.trim() || 'Empresa de ejemplo S.A.C.',
      subject: 'Mantenimiento de instalaciones', count: 12, previous: 0, updated: 0, kept: 0,
      erpRates: [10, 5, 0], fileRates: [12, 8, 0], erpTotal: '1150', fileTotal: '1200',
      conversionRate: rate,
    }}
    close={close} send={start} />;
}
