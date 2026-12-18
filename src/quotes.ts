export type QuoteErpMode = 'crear' | 'completar';

export interface QuoteModalOptions {
  sheet: string;
  rate: string;
  roundRate: boolean;
  squareMeters: boolean;
  area: string;
  service: string;
}

export interface QuoteOptions extends QuoteModalOptions {
  mode: QuoteErpMode;
  erpCode: string;
  requester: string;
  paymentCondition: string;
  overheadPct: string;
  profitPct: string;
}

export interface QuoteReport {
  id: string;
  name: string;
  date: number;
  code?: string;
  items?: string;
  total?: string;
}

export interface QuotesAPI {
  process: (file: File, options: QuoteOptions, onReading: () => void) => Promise<void>;
  history: () => Promise<QuoteReport[]>;
  open: (reportId?: string) => Promise<void>;
}
