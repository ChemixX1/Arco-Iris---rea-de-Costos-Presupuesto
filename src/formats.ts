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
export type FormatStage = 'excel' | 'pdf' | 'units' | 'export';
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
}

export interface ExportResult { folder: string; name: string; excel?: string }
export type OutputKind = 'pdf' | 'docx' | 'excel' | 'folder' | 'proformas';
export interface FormatsAPI {
  read(pdf: File, original?: File, onStage?: (stage: FormatStage) => void): Promise<FormatSource>;
  complete(id: string): Promise<FormatCompletion>;
  exportPair(request: FormatRequest): Promise<ExportResult>;
  preview(): Promise<Uint8Array>;
  open(kind: OutputKind): Promise<void>;
  clear(): Promise<void>;
}
