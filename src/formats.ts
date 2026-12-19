export type Layout = 'comercial' | 'erp' | 'gloria';
export const fieldNames = [
  'cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion', 'alcance',
  'incluye', 'aporta', 'consideraciones', 'pago', 'validez', 'inicio', 'entrega',
] as const;
export type Fields = Record<typeof fieldNames[number], string>;
export type FormatTerms = Pick<Fields,
  'alcance' | 'incluye' | 'aporta' | 'consideraciones' | 'pago' | 'validez' | 'inicio' | 'entrega'>;
export interface FormatSource {
  textos?: Record<'comercial' | 'kallpa', FormatTerms>;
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
}

export interface FormatRequest {
  id: string;
  layout: Layout;
  fields: Fields;
}

export interface ExportResult { folder: string; name: string }
export type OutputKind = 'pdf' | 'docx' | 'folder';
export interface FormatsAPI {
  read(file: File): Promise<FormatSource>;
  exportPair(request: FormatRequest): Promise<ExportResult | null>;
  open(kind: OutputKind): Promise<void>;
  clear(): Promise<void>;
}
