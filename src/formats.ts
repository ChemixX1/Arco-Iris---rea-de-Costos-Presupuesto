export const termNames = [
  'incluye', 'aporta', 'consideraciones', 'pago', 'validez', 'inicio', 'entrega', 'cierre',
] as const;
export type FormatTerms = Record<typeof termNames[number], string>;
export interface FormatCompletion {
  fields: FormatTerms;
  source: 'gemini' | 'local';
}
export const fieldNames = [
  'cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion', 'alcance',
  ...termNames,
] as const;
export type Fields = Record<typeof fieldNames[number], string>;
export type FormatStage = 'excel' | 'pdf' | 'units' | 'export' | 'save';
export const maxHistoryEntries = 100;
export const maxFormatBytes = 60 * 1024 * 1024;
export interface FormatSource {
  plantilla: FormatTerms;
  id: string;
  name: string;
  codigo: string;
  moneda: string;
  es_gloria_erp?: boolean;
  sin_igv?: boolean;
  letras?: string;
  porcentajes?: Record<string, string>;
  observacion: string;
  fields: Fields;
  partidas: {
    item: string; agrupador: string; descripcion: string; um: string;
    cantidad: string; precio: string; subtotal: string;
  }[];
  totales: Record<'subtotal' | 'gastos' | 'utilidad' | 'descuento' | 'total', string> & {
    igv?: string;
    total_con_igv?: string;
  };
  avisos: string[];
  incidencias?: string[];
  unidades?: {
    coincidencias: number;
    cambios: { item: string; erp: string; original: string; cantidadERP?: string; precioERP?: string }[];
    sinCoincidencia: number;
    sinUsar: number;
  };
}

export interface FormatRequest {
  id: string;
  fields: Fields;
  conservarImportes?: boolean;
  company?: { ruc: string; label: string; name: string };
}

export interface FormatFieldChange {
  campo: string;
  antes: string;
  despues: string;
}

export interface FormatUnitChange {
  item: string;
  descripcion: string;
  erp: string;
  original: string;
  cantidadERP?: string;
  precioERP?: string;
  cantidadFinal?: string;
  precioFinal?: string;
}

export interface FormatHistorySummary {
  id: string;
  createdAt: string;
  codigo: string;
  cotizacion: string;
  fecha: string;
  cliente: string;
  ruc: string;
  direccion: string;
  solicitante: string;
  descripcion: string;
  moneda: string;
  sinIgv?: boolean;
  total: string;
  totalConIgv?: string;
  partidasCount: number;
  pdfName: string;
  docxName: string;
  excelName?: string;
  folder: string;
  sourcePdfName: string;
  sourceExcelName?: string;
  coincidencias?: number;
  sinCoincidencia?: number;
  sinUsar?: number;
  changeCount: number;
  noticeCount: number;
}

export interface FormatDetails {
  fieldChanges: FormatFieldChange[];
  unitChanges: FormatUnitChange[];
  avisos: string[];
  incidencias: string[];
  partidas: FormatSource['partidas'];
}

export type FormatHistoryEntry = Omit<FormatHistorySummary, 'changeCount' | 'noticeCount'> & FormatDetails;

export interface ExportResult {
  folder: string;
  name: string;
  excel?: string;
}
export type OutputKind = 'pdf' | 'docx' | 'excel' | 'folder' | 'proformas';
export interface FormatHistoryQuery {
  offset?: number;
  limit?: number;
}

export interface FormatHistoryPage {
  items: FormatHistorySummary[];
  total: number;
  hasMore: boolean;
}

export interface FormatsAPI {
  read(pdf: File, original?: File, onStage?: (stage: FormatStage) => void): Promise<Pick<FormatSource, 'id' | 'fields' | 'incidencias'>>;
  complete(id: string): Promise<FormatCompletion>;
  exportPair(request: FormatRequest, onStage?: (stage: FormatStage) => void): Promise<{ entry: FormatHistorySummary; historyWarning?: string }>;
  history(): Promise<FormatHistorySummary[]>;
  historyPage(query?: FormatHistoryQuery): Promise<FormatHistoryPage>;
  detail(entryId: string): Promise<FormatDetails>;
  open(kind: OutputKind): Promise<void>;
  openHistory(entryId: string, kind: Exclude<OutputKind, 'proformas'>): Promise<void>;
  clear(): Promise<void>;
}
