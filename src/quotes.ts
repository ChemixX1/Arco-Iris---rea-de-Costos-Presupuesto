export type QuoteErpMode = 'crear' | 'completar';
export type QuoteCurrency = 'PEN' | 'USD';
export type QuoteStrategy = 'missing' | 'replaceAll';

export const excelExtensions = ['.xls', '.xlsx', '.xlsm', '.xlsb', '.xlt', '.xltx', '.xltm'];
export function isExcel(name: string) {
  return excelExtensions.some(ext => name.toLowerCase().endsWith(ext));
}

export function isMissingConnector(message: string) {
  return /falta envio_directo\.py|conector del ERP no está instalado/i.test(message);
}

export interface QuoteModalOptions {
  subject: string;
  sheet: string;
  rate: string;
  roundRate: boolean;
  squareMeters: boolean;
  area: string;
  service: string;
}

export interface QuoteOptions extends QuoteModalOptions {
  mode: QuoteErpMode;
  currency?: QuoteCurrency;
  strategy?: QuoteStrategy;
  erpCode: string;
  resolution?: QuoteResolution;
  company?: string;
  ruc: string;
  requester: string;
  paymentCondition: string;
  overheadPct: string;
  profitPct: string;
}

export interface QuoteReport {
  clientKey: string | null;
  code: string;
  date: string;
  client: string;
  subject: string;
  state: string;
  // Datos de la ficha del ERP. Importe en soles sin IGV; amountUsd en dólares cuando currency === 'USD'.
  amount?: number | null;
  amountUsd?: number | null;
  amountPending?: boolean;
  currency?: 'PEN' | 'USD' | null;
  area?: string | null;
  requester?: string | null;
  payment?: string | null;
  overheadPct?: string | number | null;
  profitPct?: string | number | null;
  CostoIndirecto?: string | number | null;
  Utilidad?: string | number | null;
  lines?: QuoteReportLine[];
}

export type Rates = 'erp' | 'file';
export interface RequiredQuoteOptions {
  needsSubject?: boolean;
  needsRate: boolean;
  services: string[];
  sheets?: string[];
  areas?: string[];
}
export type LineChoice = 'keep' | 'replace' | 'append';
export interface QuoteResolution {
  key: string;
  choices: LineChoice[];
}
export interface QuoteLine {
  descripcion: string;
  agrupador: string;
  um: string;
  precio: string;
  cantidad: string;
  codigo: string;
}
export interface QuoteReportLine extends QuoteLine {
  item?: string;
  subtotal?: string;
}
export interface QuoteReview {
  conversionRate?: string | null;
  key: string;
  code: string;
  client: string;
  matched: number;
  newCount: number;
  extraCount: number;
  conflicts: {
    sourceIndex: number;
    targetIndex: number;
    item: string;
    source: QuoteLine;
    target: QuoteLine;
    original?: { quantity: string; unit: string };
  }[];
}
export type RepairTool = 'headers' | 'normalize' | 'recalculate';
export type RepairCounts = Partial<Record<RepairTool, number>>;
export interface ExcelRepair {
  name: string;
  changes: RepairCounts;
  count: number;
  withAI: boolean;
}
export interface LocalQuoteReview {
  count: number;
  date?: string;
  total?: string;
  conversionRate?: string;
}
export type QuotePreparation =
  | ((QuotePreview | { required: RequiredQuoteOptions } | { review: QuoteReview }) & { repair?: ExcelRepair })
  | { local: LocalQuoteReview; repair?: ExcelRepair }
  | { repair: ExcelRepair; blocked: string };

export interface QuotePreview {
  lines?: QuoteReportLine[];
  code: string;
  client: string;
  subject: string;
  count: number;
  previous: number; // Partidas conservadas sin cambios.
  updated: number;
  kept: number;
  removed?: number;
  globalized?: number;
  squareMeters?: number;
  unitChanges?: {
    description: string;
    kind: 'global' | 'm2' | 'equivalente';
    sourceQuantity: string;
    sourceUnit: string;
    quantity: string;
    unit: string;
    price: string;
  }[];
  conversionRate?: string | null;
  conversion?: {
    usd: string;
    pen: string;
    lines: {
      description: string; quantity: string; unit: string; sourceQuantity: string; sourceUnit: string;
      priceUsd: string; pricePen: string; subtotalPen: string;
    }[];
  };
  erpTotal: string;
  fileTotal: string;
  erpRates: number[];
  fileRates: number[];
  token: string;
}
export interface QuoteReceipt {
  lines?: QuoteReportLine[];
  code: string;
  count: number;
  total: string;
  verified: boolean;
}
export type AssistantTurn = { role: 'user' | 'model'; text: string };
export type AssistantPatch = Partial<Pick<QuoteOptions,
  'mode' | 'erpCode' | 'currency' | 'rate' | 'strategy' | 'profitPct' | 'overheadPct'>>;
export type AssistantReply = { text: string; patch?: AssistantPatch };
export type QuoteStage = 'read' | 'structure' | 'validate' | 'erp' | 'send';
export type QuoteProgressEvent = QuoteStage | 'repair';
export type QuoteErpStatus = {
  credentials: boolean;
  erpReachable: boolean;
  python: boolean;
  connector: boolean;
};
export interface QuotesAPI {
  status: () => Promise<QuoteErpStatus>;
  configure: (user: string, password: string) => Promise<boolean>;
  ask: (turns: AssistantTurn[], allowActions?: boolean) => Promise<AssistantReply>;
  revealRepair: (name: string) => Promise<void>;
  onStage: (callback: (stage: QuoteProgressEvent) => void) => () => void;
  prepare: (file: File, options: QuoteOptions) => Promise<QuotePreparation>;
  send: (token: string, rates: Rates) => Promise<QuoteReceipt>;
  lookup: (code: string) => Promise<QuoteReport | null>;
  detail: (code: string) => Promise<QuoteReport | null>;
  history(scope: 'dashboard'): Promise<QuoteReport[]>;
  history(scope?: 'recent'): Promise<QuoteReport[] | null>;
}
