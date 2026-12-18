export interface QuoteOptions {
  sheet: string;
  rate: string;
  roundRate: boolean;
  squareMeters: boolean;
  area: string;
  service: string;
}

export interface QuoteReport {
  id: string;
  name: string;
  date: number;
  items?: string;
  total?: string;
}

export interface QuotesAPI {
  process: (file: File, options: QuoteOptions, onReading: () => void) => Promise<void>;
  history: () => Promise<QuoteReport[]>;
  open: (reportId?: string) => Promise<void>;
}
