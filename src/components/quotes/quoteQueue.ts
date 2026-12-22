import type { QuoteOptions, QuoteErpMode, QuoteCurrency } from '../../quotes';

type Destination = Pick<QuoteOptions, 'mode' | 'erpCode' | 'ruc' | 'requester' | 'paymentCondition'
  | 'overheadPct' | 'profitPct' | 'rate'> & { company: string; currency: QuoteCurrency };

export function validRate(value: string) {
  const rate = value.trim().replace(',', '.');
  return /^\d{1,14}(\.\d{1,10})?$/.test(rate) && Number(rate) >= 0.1 && Number(rate) <= 10;
}

export interface Entry {
  file: File;
  destination: Destination;
  state: 'pending' | 'reading' | 'done' | 'kept' | 'error' | 'local';
  receipt?: string;
}

export function emptyDestination(mode: QuoteErpMode = 'completar'): Destination {
  return { mode, company: '', currency: 'PEN', rate: '', erpCode: '', ruc: '', requester: '', paymentCondition: '', overheadPct: '', profitPct: '' };
}

export function addEntry(file: File, initial: Destination): Entry {
  const matches = [...file.name.matchAll(/(?:^|[^a-z0-9])CS-(\d+)-(\d{1,6})(?![a-z0-9])/gi)];
  let erpCode = initial.erpCode.trim();
  if (!erpCode && matches.length === 1) {
    const [, series, digits] = matches[0];
    const number = digits.padStart(6, '0');
    erpCode = series === '001' ? number : 'CS-' + series + '-' + number;
  }
  return { file, state: 'pending', destination: { ...initial, erpCode } };
}

export function activeEntry(entries: Entry[], selected?: File) {
  const open = entries.filter(item => item.state !== 'done' && item.state !== 'kept');
  return open.find(item => item.file === selected) ?? open.find(item => item.state === 'pending') ?? open[0];
}
