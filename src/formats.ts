export type Layout = 'comercial' | 'erp';
export const fieldNames = [
  'cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion', 'alcance',
  'incluye', 'aporta', 'consideraciones', 'pago', 'validez', 'inicio', 'entrega',
] as const;
export type Fields = Record<typeof fieldNames[number], string>;
export interface FormatSource {
  id: string;
  name: string;
  codigo: string;
  moneda: string;
  observacion: string;
  fields: Fields;
  partidas: {
    item: string; agrupador: string; descripcion: string; um: string;
    cantidad: string; precio: string; subtotal: string;
  }[];
  totales: Record<'subtotal' | 'gastos' | 'utilidad' | 'descuento' | 'total', string>;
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
