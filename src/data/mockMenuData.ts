import type { IllustrationKey } from '../components/DashboardIllustrations';

export type SidebarSectionId = 'dashboard' | 'quotes' | 'orders' | 'projects' | 'finance';

export interface CategoryOption {
  id: string;
  name: string;
  icon: IllustrationKey;
  countLabel: string;
}

export interface FeaturedCostItem {
  id: string;
  name: string;
  spec: string;
  categoryId: string;
  unitPrice: number;
  rating: number;
  totalCount: number;
  icon: IllustrationKey;
}

export interface OrderReportRow {
  id: string;
  customer: string;
  avatarBg: string;
  avatarAccent: string;
  initials: string;
  orderNumber: string;
  address: string;
  amount: number;
  status: 'Completed' | 'Pending';
}

export interface SummaryCartItem {
  id: string;
  itemId: string;
  name: string;
  spec: string;
  unitPrice: number;
  quantity: number;
  icon: IllustrationKey;
}

export const MOCK_CATEGORIES: CategoryOption[] = [
  { id: 'machinery', name: 'Maquinaria', icon: 'machinery', countLabel: '18 partidas' },
  { id: 'concrete', name: 'Concreto', icon: 'concrete', countLabel: '14 partidas' },
  { id: 'steel', name: 'Estructuras', icon: 'steel', countLabel: '12 partidas' },
  { id: 'fuel', name: 'Combustible', icon: 'fuel', countLabel: '9 partidas' },
  { id: 'logistics', name: 'Transporte', icon: 'logistics', countLabel: '15 partidas' },
  { id: 'payroll', name: 'Planillas', icon: 'payroll', countLabel: '11 partidas' },
  { id: 'valuation', name: 'Valorización', icon: 'valuation', countLabel: '8 partidas' },
];

export const MOCK_FEATURED_ITEMS: FeaturedCostItem[] = [
  {
    id: 'item-mach-320d',
    name: 'Excavadora HM',
    spec: 'Oruga 320D · Turno',
    categoryId: 'machinery',
    unitPrice: 120.0,
    rating: 4.8,
    totalCount: 1360,
    icon: 'machinery',
  },
  {
    id: 'item-conc-280',
    name: 'Concreto f’c 280',
    spec: 'Premezclado · m³',
    categoryId: 'concrete',
    unitPrice: 95.0,
    rating: 4.6,
    totalCount: 1100,
    icon: 'concrete',
  },
  {
    id: 'item-steel-g60',
    name: 'Acero Grado 60',
    spec: 'Habilitado · Ton',
    categoryId: 'steel',
    unitPrice: 75.0,
    rating: 4.7,
    totalCount: 1100,
    icon: 'steel',
  },
  {
    id: 'item-fuel-db5',
    name: 'Diésel B5 S-50',
    spec: 'Abastecimiento · Gln',
    categoryId: 'fuel',
    unitPrice: 18.5,
    rating: 4.9,
    totalCount: 940,
    icon: 'fuel',
  },
  {
    id: 'item-log-lowboy',
    name: 'Flete Cama Baja',
    spec: 'Movilización · Viaje',
    categoryId: 'logistics',
    unitPrice: 150.0,
    rating: 4.5,
    totalCount: 620,
    icon: 'logistics',
  },
  {
    id: 'item-pay-crew',
    name: 'Cuadrilla Obra',
    spec: 'Operario + Oficial',
    categoryId: 'payroll',
    unitPrice: 88.0,
    rating: 4.7,
    totalCount: 830,
    icon: 'payroll',
  },
];

export const INITIAL_ORDER_REPORTS: OrderReportRow[] = [
  {
    id: 'rep-1',
    customer: 'Carlos Mendoza',
    avatarBg: '#FACC15',
    avatarAccent: '#1F2937',
    initials: 'CM',
    orderNumber: '01845723200573',
    address: 'Planta Norte · Frente 04',
    amount: 120.45,
    status: 'Completed',
  },
  {
    id: 'rep-2',
    customer: 'Pedro Paredes',
    avatarBg: '#38BDF8',
    avatarAccent: '#0F172A',
    initials: 'PP',
    orderNumber: '01976854823047',
    address: 'Tramo Vial Sur · KM 18',
    amount: 140.45,
    status: 'Pending',
  },
  {
    id: 'rep-3',
    customer: 'Lucía Fernández',
    avatarBg: '#FB7185',
    avatarAccent: '#1E1B4B',
    initials: 'LF',
    orderNumber: '01994012008412',
    address: 'Sede Central · Almacén',
    amount: 310.0,
    status: 'Completed',
  },
  {
    id: 'rep-4',
    customer: 'Marco Quispe',
    avatarBg: '#34D399',
    avatarAccent: '#064E3B',
    initials: 'MQ',
    orderNumber: '01889340112290',
    address: 'Cantera San Martín',
    amount: 215.8,
    status: 'Pending',
  },
];

export const INITIAL_SUMMARY_CART: SummaryCartItem[] = [
  {
    id: 'cart-1',
    itemId: 'item-conc-280',
    name: 'Concreto f’c 280',
    spec: 'Premezclado · m³',
    unitPrice: 45.1,
    quantity: 2,
    icon: 'concrete',
  },
  {
    id: 'cart-2',
    itemId: 'item-mach-320d',
    name: 'Excavadora HM',
    spec: 'Oruga 320D · Turno',
    unitPrice: 32.5,
    quantity: 2,
    icon: 'machinery',
  },
];

export const FICTITIOUS_PROJECTS = [
  {
    id: 'proj-1',
    code: 'PRY-2026-014',
    name: 'Movimiento de Tierras · Tramo Vial Norte',
    location: 'Av. Industrial 1478, Sede Operaciones',
    budget: 245800,
    executed: 178400,
    manager: 'Ing. Carlos Mendoza',
    status: 'En Ejecución',
  },
  {
    id: 'proj-2',
    code: 'PRY-2026-019',
    name: 'Plataforma Logística & Patio de Maquinaria',
    location: 'Carretera Panamericana KM 24.5',
    budget: 189500,
    executed: 92400,
    manager: 'Arq. Lucía Fernández',
    status: 'En Ejecución',
  },
  {
    id: 'proj-3',
    code: 'PRY-2026-022',
    name: 'Mantenimiento Preventivo Flota Pesada Q4',
    location: 'Taller Central Arco Iris',
    budget: 94200,
    executed: 91050,
    manager: 'Ing. Pedro Paredes',
    status: 'Por Cerrar',
  },
];

export const FICTITIOUS_FINANCE_KPIS = [
  { label: 'Presupuesto Mensual Asignado', amount: '$ 148,500.00', trend: '+12.4%', positive: true },
  { label: 'Costo Directo Ejecutado', amount: '$ 96,320.45', trend: '64.8% uso', positive: true },
  { label: ' Compromisos Por Aprobar', amount: '$ 18,450.20', trend: '7 órdenes', positive: false },
];
