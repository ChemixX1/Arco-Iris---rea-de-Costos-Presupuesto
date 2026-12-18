import { useId, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Building2,
  CloudDownload,
  Compass,
  RefreshCw,
  Sparkles,
  Truck,
  UserRound,
} from 'lucide-react';

type DashboardTabId = 'dashboard' | 'structure' | 'costs' | 'budget';
type InflowMetricTab = 'costs' | 'goals' | 'inflow';
type DashboardYear = '2028' | '2029' | '2030';

interface YearDataset {
  balance: string;
  budgetLoad: number;
  totalFlow: string;
  actualChange: string;
  goalsSummary: string;
  goalsPct: number;
  goalsItems: {
    id: string;
    label: string;
    current: string;
    target: string;
    pct: number;
    barPct: number;
    iconBg: string;
    iconColor: string;
    kind: 'home' | 'travel' | 'drive' | 'hobby';
  }[];
  inflowSeries: Record<
    InflowMetricTab,
    {
      title: string;
      total: string;
      values: number[]; // 12 meses en miles (0 - 6)
      callouts: Record<number, string>;
    }
  >;
  radarValues: [number, number, number, number, number]; // 0..1 en 5 ejes
  budgetTotal: string;
  inflowRatio: number;
  outflowRatio: number;
  budgetBreakdown: {
    label: string;
    pct: number;
    amount: string;
    color: string;
  }[];
  costsTotal: string;
  costsBreakdown: {
    label: string;
    pct: number;
    amount: string;
    color: string;
  }[];
  compareCostsTotal: string;
  compareInflowTotal: string;
  annualPlanCallout: string;
}

const MONTHS = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
] as const;

const YEAR_DATA: Record<DashboardYear, YearDataset> = {
  '2028': {
    balance: '$1,840',
    budgetLoad: 37,
    totalFlow: '$17,420',
    actualChange: '+$1.6k',
    goalsSummary: '$9 850 / $11 200',
    goalsPct: 88,
    goalsItems: [
      {
        id: 'obra',
        label: 'Obra',
        current: '$3 210',
        target: '$3 200',
        pct: 100,
        barPct: 100,
        iconBg: '#E0F2FE',
        iconColor: '#0284C7',
        kind: 'home',
      },
      {
        id: 'viajes',
        label: 'Viajes',
        current: '$1 940',
        target: '$3 800',
        pct: 51,
        barPct: 51,
        iconBg: '#E2E8F0',
        iconColor: '#1E293B',
        kind: 'travel',
      },
      {
        id: 'flota',
        label: 'Flota',
        current: '$2 820',
        target: '$2 700',
        pct: 104,
        barPct: 100,
        iconBg: '#CFFAFE',
        iconColor: '#0891B2',
        kind: 'drive',
      },
      {
        id: 'equipos',
        label: 'Equipos',
        current: '$1 880',
        target: '$1 500',
        pct: 102,
        barPct: 100,
        iconBg: '#E2E8F0',
        iconColor: '#0F172A',
        kind: 'hobby',
      },
    ],
    inflowSeries: {
      inflow: {
        title: 'Ingresos',
        total: '$9,240',
        values: [3.4, 2.8, 2.4, 2.3, 2.6, 2.2, 3.1, 3.7, 4.4, 4.3, 3.9, 3.4],
        callouts: { 5: '$2.2k', 6: '$3.1k', 7: '$3.7k' },
      },
      goals: {
        title: 'Metas',
        total: '$11,200',
        values: [3.1, 3.0, 2.7, 2.9, 3.1, 2.9, 3.4, 3.9, 4.2, 4.5, 4.1, 3.8],
        callouts: { 5: '$2.9k', 6: '$3.4k', 7: '$3.9k' },
      },
      costs: {
        title: 'Costos',
        total: '$8,310',
        values: [2.9, 2.5, 2.2, 2.1, 2.4, 2.0, 2.7, 3.2, 3.8, 3.6, 3.3, 2.9],
        callouts: { 5: '$2.0k', 6: '$2.7k', 7: '$3.2k' },
      },
    },
    radarValues: [0.8, 0.38, 0.78, 0.66, 0.71],
    budgetTotal: '$10.4k',
    inflowRatio: 51,
    outflowRatio: 49,
    budgetBreakdown: [
      { label: 'Operativo', pct: 27, amount: '$2,808', color: '#1A2740' },
      { label: 'Reservas', pct: 19, amount: '$1,976', color: '#5682B1' },
      { label: 'Metas', pct: 29, amount: '$3,016', color: '#00DCF2' },
      { label: 'Pasivos', pct: 25, amount: '$2,600', color: '#1F95F2' },
    ],
    costsTotal: '$8,310',
    costsBreakdown: [
      { label: 'Maquinaria', pct: 29, amount: '$2,410', color: '#142238' },
      { label: 'Insumos', pct: 16, amount: '$1,330', color: '#14A8B8' },
      { label: 'Transporte', pct: 13, amount: '$1,080', color: '#0373B8' },
      { label: 'Compras', pct: 15, amount: '$1,246', color: '#00DFEE' },
      { label: 'Operación', pct: 20, amount: '$1,662', color: '#5482B1' },
      { label: 'Otros', pct: 7, amount: '$582', color: '#A6B1C4' },
    ],
    compareCostsTotal: '$8,310',
    compareInflowTotal: '$9,240',
    annualPlanCallout: '$14.2k',
  },
  '2029': {
    balance: '$2,102',
    budgetLoad: 41,
    totalFlow: '$19,948',
    actualChange: '+$2.0k',
    goalsSummary: '$11 150 / $12 500',
    goalsPct: 93,
    goalsItems: [
      {
        id: 'obra',
        label: 'Obra',
        current: '$3 743',
        target: '$3 500',
        pct: 107,
        barPct: 100,
        iconBg: '#DDF0FF',
        iconColor: '#1D84E6',
        kind: 'home',
      },
      {
        id: 'viajes',
        label: 'Viajes',
        current: '$2 125',
        target: '$4 000',
        pct: 53,
        barPct: 53,
        iconBg: '#E2E8F2',
        iconColor: '#1A2740',
        kind: 'travel',
      },
      {
        id: 'flota',
        label: 'Flota',
        current: '$3 179',
        target: '$3 000',
        pct: 106,
        barPct: 100,
        iconBg: '#CCFBF1',
        iconColor: '#06B6D4',
        kind: 'drive',
      },
      {
        id: 'equipos',
        label: 'Equipos',
        current: '$2 103',
        target: '$2 000',
        pct: 105,
        barPct: 100,
        iconBg: '#E2E8F2',
        iconColor: '#142238',
        kind: 'hobby',
      },
    ],
    inflowSeries: {
      inflow: {
        title: 'Ingresos',
        total: '$10,508',
        values: [3.85, 3.15, 2.7, 2.6, 2.9, 3.55, 4.15, 4.75, 5.05, 4.95, 4.45, 3.85],
        callouts: { 5: '$2.5k', 6: '$3.5k', 7: '$4.1k' },
      },
      goals: {
        title: 'Metas',
        total: '$12,500',
        values: [3.4, 3.2, 3.0, 3.1, 3.4, 3.9, 4.4, 4.9, 5.2, 5.1, 4.7, 4.2],
        callouts: { 5: '$3.1k', 6: '$3.8k', 7: '$4.4k' },
      },
      costs: {
        title: 'Costos',
        total: '$9,442',
        values: [3.3, 2.9, 2.5, 2.4, 2.7, 3.1, 3.6, 4.0, 4.4, 4.2, 3.8, 3.3],
        callouts: { 5: '$2.3k', 6: '$3.0k', 7: '$3.6k' },
      },
    },
    radarValues: [0.89, 0.42, 0.88, 0.72, 0.77],
    budgetTotal: '$11.6k',
    inflowRatio: 53,
    outflowRatio: 47,
    budgetBreakdown: [
      { label: 'Operativo', pct: 26, amount: '$3,040', color: '#1A2740' },
      { label: 'Reservas', pct: 20, amount: '$2,312', color: '#5682B1' },
      { label: 'Metas', pct: 28, amount: '$3,206', color: '#00DCF2' },
      { label: 'Pasivos', pct: 26, amount: '$3,001', color: '#1F95F2' },
    ],
    costsTotal: '$9,442',
    costsBreakdown: [
      { label: 'Maquinaria', pct: 29, amount: '$2,739', color: '#142238' },
      { label: 'Insumos', pct: 16, amount: '$1,476', color: '#14A8B8' },
      { label: 'Transporte', pct: 13, amount: '$1,220', color: '#0373B8' },
      { label: 'Compras', pct: 15, amount: '$1,460', color: '#00DFEE' },
      { label: 'Operación', pct: 20, amount: '$1,917', color: '#5482B1' },
      { label: 'Otros', pct: 7, amount: '$640', color: '#A6B1C4' },
    ],
    compareCostsTotal: '$9,440',
    compareInflowTotal: '$10,508',
    annualPlanCallout: '$16.5k',
  },
  '2030': {
    balance: '$2,680',
    budgetLoad: 46,
    totalFlow: '$23,410',
    actualChange: '+$2.8k',
    goalsSummary: '$13 480 / $14 200',
    goalsPct: 95,
    goalsItems: [
      {
        id: 'obra',
        label: 'Obra',
        current: '$4 180',
        target: '$3 900',
        pct: 107,
        barPct: 100,
        iconBg: '#DDF0FF',
        iconColor: '#1D84E6',
        kind: 'home',
      },
      {
        id: 'viajes',
        label: 'Viajes',
        current: '$2 760',
        target: '$4 200',
        pct: 66,
        barPct: 66,
        iconBg: '#E2E8F2',
        iconColor: '#1A2740',
        kind: 'travel',
      },
      {
        id: 'flota',
        label: 'Flota',
        current: '$3 890',
        target: '$3 600',
        pct: 108,
        barPct: 100,
        iconBg: '#CCFBF1',
        iconColor: '#06B6D4',
        kind: 'drive',
      },
      {
        id: 'equipos',
        label: 'Equipos',
        current: '$2 650',
        target: '$2 500',
        pct: 106,
        barPct: 100,
        iconBg: '#E2E8F2',
        iconColor: '#142238',
        kind: 'hobby',
      },
    ],
    inflowSeries: {
      inflow: {
        title: 'Ingresos',
        total: '$12,890',
        values: [4.1, 3.6, 3.2, 3.1, 3.5, 4.1, 4.7, 5.3, 5.6, 5.5, 5.0, 4.4],
        callouts: { 5: '$3.1k', 6: '$4.1k', 7: '$4.8k' },
      },
      goals: {
        title: 'Metas',
        total: '$14,200',
        values: [3.9, 3.7, 3.4, 3.6, 3.9, 4.4, 4.9, 5.5, 5.8, 5.6, 5.2, 4.8],
        callouts: { 5: '$3.6k', 6: '$4.3k', 7: '$5.0k' },
      },
      costs: {
        title: 'Costos',
        total: '$10,620',
        values: [3.5, 3.2, 2.8, 2.7, 3.0, 3.5, 4.0, 4.5, 4.8, 4.6, 4.2, 3.7],
        callouts: { 5: '$2.7k', 6: '$3.4k', 7: '$4.0k' },
      },
    },
    radarValues: [0.94, 0.56, 0.92, 0.79, 0.84],
    budgetTotal: '$13.8k',
    inflowRatio: 57,
    outflowRatio: 43,
    budgetBreakdown: [
      { label: 'Operativo', pct: 25, amount: '$3,450', color: '#1A2740' },
      { label: 'Reservas', pct: 22, amount: '$3,036', color: '#5682B1' },
      { label: 'Metas', pct: 29, amount: '$4,002', color: '#00DCF2' },
      { label: 'Pasivos', pct: 24, amount: '$3,312', color: '#1F95F2' },
    ],
    costsTotal: '$10,620',
    costsBreakdown: [
      { label: 'Maquinaria', pct: 29, amount: '$3,080', color: '#142238' },
      { label: 'Insumos', pct: 16, amount: '$1,699', color: '#14A8B8' },
      { label: 'Transporte', pct: 13, amount: '$1,381', color: '#0373B8' },
      { label: 'Compras', pct: 15, amount: '$1,593', color: '#00DFEE' },
      { label: 'Operación', pct: 20, amount: '$2,124', color: '#5482B1' },
      { label: 'Otros', pct: 7, amount: '$743', color: '#A6B1C4' },
    ],
    compareCostsTotal: '$10,620',
    compareInflowTotal: '$12,890',
    annualPlanCallout: '$19.4k',
  },
};

const TOP_TABS: { id: DashboardTabId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'structure', label: 'Estructura' },
  { id: 'costs', label: 'Costos' },
  { id: 'budget', label: 'Presupuesto' },
];

export function HomeFinanceDashboard() {
  const uid = useId().replace(/:/g, '');
  const [activeTopTab, setActiveTopTab] = useState<DashboardTabId>('dashboard');
  const [selectedYear, setSelectedYear] = useState<DashboardYear>('2029');
  const [inflowTab, setInflowTab] = useState<InflowMetricTab>('inflow');
  const [highlightedMonths, setHighlightedMonths] = useState<number[]>([5, 6, 7]);
  const [showCompareGoals, setShowCompareGoals] = useState(true);
  const [showCompareInflow, setShowCompareInflow] = useState(true);

  const data = YEAR_DATA[selectedYear];
  const currentInflow = data.inflowSeries[inflowTab];

  const handleToggleMonth = (idx: number) => {
    const start = Math.max(0, Math.min(9, idx - 1));
    setHighlightedMonths([start, start + 1, start + 2]);
  };

  const cardHighlightClass = (section: DashboardTabId) => {
    if (activeTopTab === 'dashboard') return 'border-[#E3ECF5]';
    return activeTopTab === section
      ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/20'
      : 'border-[#E3ECF5] opacity-85';
  };

  return (
    <div className="flex h-full min-h-[630px] w-full flex-col bg-[#FFFFFF]">
      {/* ==================== ENCABEZADO SUPERIOR DEL DASHBOARD ==================== */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F7] pb-3.5">
        {/* Marca izquierda con ícono de barras + flecha ascendente */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0F7FF] border border-[#DCEBFA]">
            <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
              <rect x="4" y="17" width="3.5" height="6.5" rx="1" fill="#5482B1" />
              <rect x="9.5" y="14" width="3.5" height="9.5" rx="1" fill="#2589F5" />
              <rect x="15" y="11" width="3.5" height="12.5" rx="1" fill="#06B6D4" />
              <rect x="20.5" y="8.5" width="3.5" height="15" rx="1" fill="#142238" />
              <path
                d="M4.5 14.5C9.5 13.8 14.8 10.5 22.5 4.8M22.5 4.8H17.6M22.5 4.8V9.4"
                stroke="#06B6D4"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="text-[18px] font-bold tracking-tight text-[#0F172A] lg:text-[19.5px]">
            Costos &amp; Finanzas
          </h1>
        </div>

        {/* Píldoras centrales: Dashboard | Estructura | Costos | Presupuesto */}
        <div className="flex flex-wrap items-center gap-2 lg:gap-3">
          {TOP_TABS.map((tab) => {
            const isActive = activeTopTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTopTab(tab.id)}
                className={`relative cursor-pointer rounded-full border px-4 py-1.5 text-[11.5px] font-semibold transition-all lg:px-5 ${
                  isActive
                    ? 'border-[#5495D6] bg-[#5B9BD5] text-white shadow-[0_4px_12px_rgba(91,155,213,0.30)]'
                    : 'border-[#D9E3EE] bg-[#FFFFFF] text-[#475569] hover:border-[#94A3B8] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Selector de años a la derecha: 2028 | 2029 | 2030 */}
        <div className="flex items-center gap-5 pr-1">
          {(['2028', '2029', '2030'] as const).map((yr) => {
            const active = selectedYear === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`relative cursor-pointer text-[12px] transition-colors ${
                  active
                    ? 'font-extrabold text-[#0F172A]'
                    : 'font-medium text-[#7A8BA0] hover:text-[#0F172A]'
                }`}
              >
                {yr}
                {active && (
                  <motion.span
                    layoutId="dashboard-year-indicator"
                    className="absolute -bottom-1 left-1/2 h-[2.5px] w-4 -translate-x-1/2 rounded-full bg-[#06B6D4]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ==================== BENTO GRID PRINCIPAL EN TEMA BLANCO PURO ==================== */}
      <div className="mt-3.5 grid flex-1 min-h-0 grid-cols-1 gap-3.5 lg:grid-cols-[repeat(24,minmax(0,1fr))] lg:grid-rows-[1.08fr_0.96fr_0.86fr]">
        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 1 (IZQUIERDA ALTA): BALANCE + FLUJO TOTAL + METAS                          */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] p-3 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[1/7] lg:row-[1/3] ${cardHighlightClass('budget')}`}
        >
          {/* Sub-tarjeta interna blanca elevada (diseño card-in-card del 1er dashboard en blanco) */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-[18px] border border-[#DCE7F3] bg-gradient-to-b from-[#FFFFFF] via-[#FAFDFF] to-[#EFF8FC] p-3.5 shadow-[0_8px_20px_rgba(14,116,144,0.065),0_2px_5px_rgba(15,23,42,0.03)]">
            {/* Fila 1: Balance + Avatar badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-[12px] font-semibold text-[#475569]">Balance</span>
                <span className="text-[19px] font-extrabold tracking-tight text-[#0F172A]">
                  {data.balance}
                </span>
              </div>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#CFE2F7] bg-[#EAF4FF] text-[#1E6FD9]">
                <UserRound className="h-4 w-4" strokeWidth={2.1} />
              </div>
            </div>

            {/* Fila 2: Chip de tarjeta + máscara + Carga Presupuestal circular 41% */}
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {/* Mini tarjeta corporativa */}
                  <div className="flex h-[18px] w-[27px] shrink-0 flex-col justify-between rounded-[4px] border border-[#CBD5E1] bg-gradient-to-br from-[#F8FAFC] to-[#E2E8F0] p-[2.5px]">
                    <div className="h-[3px] w-full rounded-[1px] bg-[#64748B]" />
                    <div className="h-[3.5px] w-[8px] rounded-[1px] bg-[#06B6D4]" />
                  </div>
                  <span className="truncate text-[10px] font-semibold tracking-[0.12em] text-[#64748B]">
                    **** **** **** ****
                  </span>
                </div>

                <div className="mt-2">
                  <div className="text-[16.5px] font-extrabold leading-tight text-[#0F172A]">
                    {data.totalFlow}
                  </div>
                  <div className="text-[10px] font-medium text-[#64748B]">Flujo Total</div>
                </div>
              </div>

              {/* Indicador circular Carga Presupuestal (41%) */}
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-right text-[9.5px] font-medium leading-tight text-[#64748B]">
                  Carga
                  <br />
                  Presup.
                </span>
                <CircularLoadGauge percentage={data.budgetLoad} />
              </div>
            </div>

            {/* Fila 3: Curva suave de flujo con 3 nodos luminosos y guías verticales */}
            <div className="relative -mx-3.5 mt-1.5 h-[62px]">
              <svg
                viewBox="0 0 240 66"
                preserveAspectRatio="none"
                className="h-full w-full"
              >
                <defs>
                  <linearGradient id={`balance-wave-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <path
                  d="M 0,44 C 24,52 46,56 72,46 C 96,36 112,26 138,22 C 164,18 190,8 214,10 C 226,11 234,16 240,21 L 240,66 L 0,66 Z"
                  fill={`url(#balance-wave-${uid})`}
                />
                <path
                  d="M 0,44 C 24,52 46,56 72,46 C 96,36 112,26 138,22 C 164,18 190,8 214,10 C 226,11 234,16 240,21"
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {[
                  { x: 112, y: 27.5 },
                  { x: 136, y: 22.3 },
                  { x: 160, y: 18.4 },
                ].map((pt, i) => (
                  <g key={i}>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.x}
                      y2="65"
                      stroke="#06B6D4"
                      strokeOpacity="0.32"
                      strokeWidth="1"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="4.2"
                      fill="#06B6D4"
                      fillOpacity="0.25"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="2.4"
                      fill="#FFFFFF"
                      stroke="#0891B2"
                      strokeWidth="1.6"
                    />
                  </g>
                ))}
              </svg>
            </div>

            {/* Fila 4: Cambio Actual +$2.0k */}
            <div className="mt-0.5 flex items-center gap-2 text-[10px]">
              <span className="font-semibold text-[#475569]">Cambio Actual</span>
              <span className="font-extrabold text-[#0891B2]">{data.actualChange}</span>
            </div>
          </div>

          {/* Bloque inferior de Tarjeta 1: Metas ($11 150 / $12 500 · 93%) */}
          <div className="mt-3 flex flex-1 flex-col justify-between px-1 pt-0.5">
            <div>
              <div className="flex items-baseline justify-between gap-1.5">
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#0F172A]">Metas</span>
                  <span className="truncate text-[11px] font-bold text-[#334155]">
                    {data.goalsSummary}
                  </span>
                </div>
                <span className="shrink-0 text-[12px] font-extrabold text-[#0F172A]">
                  {data.goalsPct}%
                </span>
              </div>

              {/* Barra principal luminosa cyan-azul */}
              <div className="mt-1.5 h-[8px] w-full overflow-hidden rounded-full bg-[#EAF0F7]">
                <motion.div
                  initial={false}
                  animate={{ width: `${data.goalsPct}%` }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-gradient-to-r from-[#2589F5] via-[#06B6D4] to-[#00E1F5]"
                />
              </div>
            </div>

            {/* 4 sub-metas con ícono, etiqueta, montos y porcentaje */}
            <div className="mt-2.5 flex flex-col gap-2">
              {data.goalsItems.map((g) => (
                <div key={g.id} className="flex items-center gap-2">
                  <div
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: g.iconBg, color: g.iconColor }}
                  >
                    {g.kind === 'home' && <Building2 className="h-3.5 w-3.5" />}
                    {g.kind === 'travel' && <Compass className="h-3.5 w-3.5" />}
                    {g.kind === 'drive' && <Truck className="h-3.5 w-3.5" />}
                    {g.kind === 'hobby' && <Sparkles className="h-3.5 w-3.5" />}
                  </div>

                  <span className="w-[44px] shrink-0 truncate text-[10.5px] font-medium text-[#475569]">
                    {g.label}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[9.8px]">
                      <span className="truncate font-medium text-[#64748B]">
                        {g.current} / {g.target}
                      </span>
                      <span className="ml-1 shrink-0 font-bold text-[#334155]">
                        {g.pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-[#E8EEF5]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#5B9BD5] to-[#06B6D4]"
                        style={{ width: `${g.barPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 2 (CENTRO ARRIBA): INGRESOS (12 BARRAS MENSUALES + CALLOUTS)               */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] px-4 py-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[7/19] lg:row-[1/2] ${cardHighlightClass('dashboard')}`}
        >
          {/* Encabezado: Título | Switch [Costos | Metas | Ingresos] | Monto Total */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">
              {currentInflow.title}
            </h2>

            <div className="flex items-center overflow-hidden rounded-lg border border-[#DCE6F2] bg-[#F6F9FC] p-0.5 text-[10.5px]">
              {(
                [
                  { id: 'costs', label: 'Costos' },
                  { id: 'goals', label: 'Metas' },
                  { id: 'inflow', label: 'Ingresos' },
                ] as const
              ).map((t) => {
                const active = inflowTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInflowTab(t.id)}
                    className={`cursor-pointer rounded-md px-3 py-1 font-semibold transition-all ${
                      active
                        ? 'bg-[#5B9BD5] text-white shadow-2xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <span className="text-[15px] font-extrabold text-[#0F172A]">
              {currentInflow.total}
            </span>
          </div>

          {/* Gráfico de 12 barras con eje Y (0..6k) */}
          <div className="mt-2.5 flex flex-1 min-h-[135px] flex-col justify-end">
            <div className="relative flex flex-1 items-stretch gap-2.5">
              {/* Eje Y */}
              <div className="flex flex-col justify-between py-0.5 pr-1 text-right text-[9.5px] font-medium text-[#7A8BA0]">
                <span>6k</span>
                <span>5k</span>
                <span>4k</span>
                <span>3k</span>
                <span>2k</span>
                <span>1k</span>
                <span>0</span>
              </div>

              {/* Área de barras + líneas guía */}
              <div className="relative flex flex-1 flex-col justify-end">
                {/* Líneas horizontales sutiles */}
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between py-1.5">
                  {[0, 1, 2, 3, 4, 5, 6].map((line) => (
                    <div key={line} className="w-full border-b border-[#F0F4F9]" />
                  ))}
                </div>

                {/* 12 columnas */}
                <div className="relative z-10 grid h-full grid-cols-12 items-end gap-1.5 pt-4 pb-1 sm:gap-2.5">
                  {currentInflow.values.map((val, idx) => {
                    const isHighlighted = highlightedMonths.includes(idx);
                    const pctHeight = Math.min(100, Math.round((val / 6) * 100));
                    const callout =
                      currentInflow.callouts[idx] ?? `$${val.toFixed(1)}k`;

                    return (
                      <button
                        key={MONTHS[idx]}
                        type="button"
                        onClick={() => handleToggleMonth(idx)}
                        title={`${MONTHS[idx]}: $${val.toFixed(2)}k`}
                        className="group relative flex h-full cursor-pointer flex-col items-center justify-end focus:outline-none"
                      >
                        {isHighlighted && (
                          <span className="mb-1 whitespace-nowrap text-[9.5px] font-extrabold text-[#0F172A]">
                            {callout}
                          </span>
                        )}
                        <motion.div
                          initial={false}
                          animate={{ height: `${pctHeight}%` }}
                          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                          className={`w-full max-w-[20px] rounded-t-[6px] rounded-b-[3px] transition-transform group-hover:scale-x-105 ${
                            isHighlighted
                              ? 'bg-gradient-to-b from-[#1BE1EC] to-[#0E9AAD] shadow-[0_6px_14px_rgba(6,182,212,0.28)]'
                              : 'bg-gradient-to-b from-[#3E4A5E] to-[#2D3748] opacity-90 group-hover:opacity-100'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Píldoras inferiores de meses (ENE .. DIC) */}
            <div className="mt-1.5 flex items-center gap-2.5">
              <div className="w-[18px] shrink-0" />
              <div className="grid flex-1 grid-cols-12 gap-1 sm:gap-1.5">
                {MONTHS.map((m, idx) => {
                  const isHighlighted = highlightedMonths.includes(idx);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleToggleMonth(idx)}
                      className={`cursor-pointer rounded-[4px] py-[2.5px] text-center text-[8.5px] font-bold tracking-wider transition-colors ${
                        isHighlighted
                          ? 'bg-[#5B9BD5] text-white shadow-2xs'
                          : 'border border-[#E7EEF6] bg-[#F8FAFD] text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 3 (DERECHA ARRIBA): ESTRUCTURA (GRÁFICO RADAR PENTAGONAL)                  */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] p-4 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[19/25] lg:row-[1/2] ${cardHighlightClass('structure')}`}
        >
          <div className="leading-tight">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">Estructura</h2>
            <span className="text-[11px] font-semibold text-[#475569]">Ingresos</span>
          </div>

          <div className="my-auto flex items-center justify-center">
            <PentagonRadarChart values={data.radarValues} />
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 4 (CENTRO MEDIO): PRESUPUESTO (DONA $11.6k + FLUJOS + BALANCE)             */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-center rounded-[22px] border bg-[#FFFFFF] px-4 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[7/19] lg:row-[2/3] ${cardHighlightClass('budget')}`}
        >
          <div className="flex h-full flex-col gap-3 sm:flex-row sm:items-center">
            {/* Lado izquierdo: Título Presupuesto + Dona $11.6k */}
            <div className="flex shrink-0 flex-col items-start justify-between sm:w-[150px]">
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">Presupuesto</h2>
              <div className="mt-1 flex w-full items-center justify-center">
                <MultiSegmentDonut
                  size={116}
                  strokeWidth={18}
                  centerTitle={data.budgetTotal}
                  segments={data.budgetBreakdown.map((b) => ({
                    pct: b.pct,
                    color: b.color,
                  }))}
                />
              </div>
            </div>

            {/* Lado derecho: Barras de Ingresos/Egresos + Desglose + Mini tarjeta Balance */}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
              {/* Filas Ingresos (53%) y Egresos (47%) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DCE7F3] bg-[#F7FAFE] text-[#475569] shadow-2xs">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </div>
                  <span className="w-[54px] shrink-0 text-[10.5px] font-semibold text-[#475569]">
                    Ingresos
                  </span>
                  <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-[#EAF0F7]">
                    <motion.div
                      initial={false}
                      animate={{ width: `${data.inflowRatio}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#06B6D4]"
                    />
                  </div>
                  <span className="w-[30px] text-right text-[11px] font-bold text-[#475569]">
                    {data.inflowRatio}%
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DCE7F3] bg-[#F7FAFE] text-[#475569] shadow-2xs">
                    <CloudDownload className="h-3.5 w-3.5" />
                  </div>
                  <span className="w-[54px] shrink-0 text-[10.5px] font-semibold text-[#475569]">
                    Egresos
                  </span>
                  <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-[#EAF0F7]">
                    <motion.div
                      initial={false}
                      animate={{ width: `${data.outflowRatio}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#38BDF8]"
                    />
                  </div>
                  <span className="w-[30px] text-right text-[11px] font-bold text-[#475569]">
                    {data.outflowRatio}%
                  </span>
                </div>
              </div>

              {/* Tabla de 4 rubros + Mini tarjeta elevada de Balance */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  {data.budgetBreakdown.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1fr_34px_48px] items-center gap-1.5 text-[10.5px]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="truncate font-medium text-[#475569]">
                          {row.label}
                        </span>
                      </div>
                      <span className="text-right font-semibold text-[#64748B]">
                        {row.pct}%
                      </span>
                      <span className="text-right font-bold text-[#334155]">
                        {row.amount}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Mini-contenedor blanco elevado de Balance ($2,102) */}
                <div className="flex shrink-0 flex-col items-center justify-center rounded-[16px] border border-[#DCE6F2] bg-[#FFFFFF] px-3.5 py-2.5 shadow-[0_6px_16px_rgba(15,23,42,0.06)]">
                  <span className="text-[15.5px] font-extrabold text-[#0F172A]">
                    {data.balance}
                  </span>
                  <span className="text-[10px] font-medium text-[#64748B]">Balance</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 5 (DERECHA MEDIA-BAJA): COSTOS (DONA GRANDE $9,442 + 6 CATEGORÍAS)         */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] p-4 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[19/25] lg:row-[2/4] ${cardHighlightClass('costs')}`}
        >
          <h2 className="text-[14.5px] font-bold text-[#0F172A]">Costos</h2>

          <div className="my-1.5 flex items-center justify-center">
            <MultiSegmentDonut
              size={158}
              strokeWidth={24}
              centerTitle={data.costsTotal}
              centerSubtitle="Total"
              segments={data.costsBreakdown.map((c) => ({
                pct: c.pct,
                color: c.color,
              }))}
            />
          </div>

          <div className="space-y-1.5">
            {data.costsBreakdown.map((item) => (
              <div
                key={item.label}
                className="grid grid-cols-[1fr_34px_52px] items-center gap-1.5 rounded-lg px-1 py-0.5 text-[10.8px] transition-colors hover:bg-[#F6F9FC]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate font-medium text-[#475569]">
                    {item.label}
                  </span>
                </div>
                <span className="text-right font-semibold text-[#64748B]">
                  {item.pct}%
                </span>
                <span className="text-right font-bold text-[#334155]">
                  {item.amount}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 6 (ABAJO IZQUIERDA): COMPARAR COSTOS (DOBLE ONDA SUAVE + SWITCHES)         */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] px-4 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[1/12] lg:row-[3/4] ${cardHighlightClass('costs')}`}
        >
          {/* Encabezado con switches interactivos Metas e Ingresos */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[13.5px] font-bold text-[#0F172A]">
                Comparar Costos
              </h2>
              <span className="text-[12px] font-bold text-[#2589F5]">
                {data.compareCostsTotal}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10.5px]">
              {/* Switch Metas */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[#334155]">Metas</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompareGoals}
                  onClick={() => setShowCompareGoals((v) => !v)}
                  className={`relative flex h-[18px] w-[34px] cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                    showCompareGoals ? 'bg-[#12263F]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`h-[14px] w-[14px] rounded-full transition-transform ${
                      showCompareGoals
                        ? 'translate-x-0 bg-[#00E1F5] shadow-[0_0_6px_#00E1F5]'
                        : 'translate-x-[15px] bg-white'
                    }`}
                  />
                </button>
              </div>

              {/* Monto + Switch Ingresos */}
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#14A8B8]">
                  {data.compareInflowTotal}
                </span>
                <span className="font-semibold text-[#334155]">Ingresos</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompareInflow}
                  onClick={() => setShowCompareInflow((v) => !v)}
                  className={`relative flex h-[18px] w-[34px] cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                    showCompareInflow ? 'bg-[#127C8C]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`h-[14px] w-[14px] rounded-full transition-transform ${
                      showCompareInflow
                        ? 'translate-x-[15px] bg-[#2CE6D8] shadow-[0_0_6px_#2CE6D8]'
                        : 'translate-x-0 bg-white'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Gráfico de doble curva sinusoidal / spline con marcadores en JUN-JUL-AGO */}
          <div className="relative mt-1 flex-1 min-h-[76px]">
            <svg
              viewBox="0 0 440 92"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              <defs>
                <linearGradient id={`cmp-blue-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2589F5" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2589F5" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id={`cmp-cyan-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.20" />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Líneas guía horizontales */}
              {[18, 38, 58, 78].map((gy) => (
                <line
                  key={gy}
                  x1="8"
                  y1={gy}
                  x2="432"
                  y2={gy}
                  stroke="#EEF2F7"
                  strokeWidth="1"
                />
              ))}

              {/* Curva 1: Metas (Azul) */}
              {showCompareGoals && (
                <g>
                  <path
                    d="M 18,62 C 65,68 115,74 162,58 C 205,43 232,27 272,33 C 312,39 348,18 386,21 C 405,23 418,30 426,34 L 426,88 L 18,88 Z"
                    fill={`url(#cmp-blue-${uid})`}
                  />
                  <path
                    d="M 18,62 C 65,68 115,74 162,58 C 205,43 232,27 272,33 C 312,39 348,18 386,21 C 405,23 418,30 426,34"
                    fill="none"
                    stroke="#2589F5"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* Curva 2: Ingresos (Cyan/Teal) */}
              {showCompareInflow && (
                <g>
                  <path
                    d="M 18,38 C 72,54 126,64 176,55 C 224,46 266,24 316,17 C 358,11 396,20 426,32 L 426,88 L 18,88 Z"
                    fill={`url(#cmp-cyan-${uid})`}
                  />
                  <path
                    d="M 18,38 C 72,54 126,64 176,55 C 224,46 266,24 316,17 C 358,11 396,20 426,32"
                    fill="none"
                    stroke="#0EA5B7"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* 3 líneas verticales y nodos destacados sobre los meses seleccionados */}
              {highlightedMonths.map((mIdx) => {
                const x = 18 + (mIdx / 11) * 408;
                const yNode = 38 - Math.sin((mIdx / 11) * Math.PI) * 10;
                return (
                  <g key={mIdx}>
                    <line
                      x1={x}
                      y1="14"
                      x2={x}
                      y2="88"
                      stroke="#3B82F6"
                      strokeOpacity="0.4"
                      strokeWidth="1.1"
                    />
                    <circle
                      cx={x}
                      cy={yNode}
                      r="4.4"
                      fill="#2589F5"
                      fillOpacity="0.22"
                    />
                    <circle
                      cx={x}
                      cy={yNode}
                      r="2.5"
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth="1.7"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Meses inferiores ENE..DIC con JUN-JUL-AGO iluminados en azul */}
          <div className="mt-1 grid grid-cols-12 gap-1">
            {MONTHS.map((m, idx) => {
              const active = highlightedMonths.includes(idx);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleToggleMonth(idx)}
                  className={`cursor-pointer rounded-[4px] py-[2.5px] text-center text-[8.5px] font-bold tracking-wider transition-colors ${
                    active
                      ? 'bg-[#0E87E3] text-white shadow-2xs'
                      : 'bg-[#F6F9FC] text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </section>

        {/* ---------------------------------------------------------------------------------- */}
        {/* TARJETA 7 (ABAJO CENTRO): PLANES ANUALES (PARES DE BARRAS 2028 | 2029 | 2030)      */}
        {/* ---------------------------------------------------------------------------------- */}
        <section
          className={`flex flex-col justify-between rounded-[22px] border bg-[#FFFFFF] px-4 py-3 shadow-[0_10px_28px_rgba(15,23,42,0.055),0_2px_6px_rgba(15,23,42,0.025)] transition-all lg:col-[12/19] lg:row-[3/4] ${cardHighlightClass('budget')}`}
        >
          <h2 className="text-[13.5px] font-bold text-[#0F172A]">Planes Anuales</h2>

          <div className="mt-1 flex flex-1 items-end justify-around gap-3 px-2 pt-4">
            {(
              [
                { yr: '2028', blueH: 38, targetH: 38, cyanFill: 0 },
                { yr: '2029', blueH: 66, targetH: 66, cyanFill: 84 },
                { yr: '2030', blueH: 85, targetH: 90, cyanFill: 0 },
              ] as const
            ).map((plan) => {
              const isSelected = selectedYear === plan.yr;
              const fillPct = isSelected ? 84 : plan.cyanFill;
              return (
                <button
                  key={plan.yr}
                  type="button"
                  onClick={() => setSelectedYear(plan.yr)}
                  className="group flex h-full cursor-pointer flex-col items-center justify-end focus:outline-none"
                >
                  <div className="relative flex h-[86px] items-end gap-1.5">
                    {/* Barra izquierda azul sólida */}
                    <motion.div
                      initial={false}
                      animate={{ height: `${plan.blueH}%` }}
                      className="w-[15px] rounded-[3px] bg-gradient-to-b from-[#4F86F7] to-[#3466E8] shadow-2xs transition-transform group-hover:scale-y-105"
                    />

                    {/* Barra derecha contorneada (con relleno cyan luminoso en el año activo) */}
                    <div
                      className="relative flex w-[15px] flex-col justify-end rounded-[3px] border border-[#B8C7D9] bg-[#F8FAFD]"
                      style={{ height: `${plan.targetH}%` }}
                    >
                      {isSelected && (
                        <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9.5px] font-extrabold text-[#0F172A]">
                          {data.annualPlanCallout}
                        </span>
                      )}
                      {fillPct > 0 && (
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${fillPct}%` }}
                          transition={{ duration: 0.4 }}
                          className="w-full rounded-[2px] bg-gradient-to-b from-[#00E6F7] to-[#06B6D4] shadow-[0_0_10px_rgba(6,182,212,0.32)]"
                        />
                      )}
                    </div>
                  </div>

                  <span
                    className={`mt-2 text-[11px] transition-colors ${
                      isSelected
                        ? 'font-extrabold text-[#0F172A]'
                        : 'font-medium text-[#7A8BA0] group-hover:text-[#0F172A]'
                    }`}
                  >
                    {plan.yr}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================ */
/* SUBCOMPONENTES SVG DE PRECISIÓN PARA LOS GRÁFICOS DEL DASHBOARD              */
/* ============================================================================ */

function CircularLoadGauge({ percentage }: { percentage: number }) {
  const size = 38;
  const stroke = 2.8;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percentage / 100) * circ;

  return (
    <div className="relative flex h-[38px] w-[38px] items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#E2ECF6"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#06B6D4"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-[9.5px] font-extrabold text-[#0F172A]">
        {percentage}%
      </span>
    </div>
  );
}

function MultiSegmentDonut({
  size,
  strokeWidth,
  centerTitle,
  centerSubtitle,
  segments,
}: {
  size: number;
  strokeWidth: number;
  centerTitle: string;
  centerSubtitle?: string;
  segments: { pct: number; color: string }[];
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth) / 2 - 2;
  const circ = 2 * Math.PI * r;

  const computedArcs = useMemo(() => {
    const total = segments.reduce((acc, s) => acc + s.pct, 0) || 100;
    let accumulated = 0;
    return segments.map((seg) => {
      const ratio = seg.pct / total;
      const segLen = Math.max(0, ratio * circ - 2.2); // separación limpia entre segmentos
      const dashArray = `${segLen} ${circ - segLen}`;
      const dashOffset = -accumulated * circ;
      accumulated += ratio;
      return {
        color: seg.color,
        dashArray,
        dashOffset,
      };
    });
  }, [circ, segments]);

  const innerDiscSize = Math.round(size - strokeWidth * 2 - 6);

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        {computedArcs.map((arc, idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={arc.color}
            strokeWidth={strokeWidth}
            strokeDasharray={arc.dashArray}
            strokeDashoffset={arc.dashOffset}
          />
        ))}
      </svg>

      {/* Disco central blanco elevado con sombra suave igual que en la referencia */}
      <div
        className="absolute flex flex-col items-center justify-center rounded-full border border-[#EBF1F8] bg-[#FFFFFF] shadow-[0_6px_16px_rgba(15,23,42,0.10)]"
        style={{ width: innerDiscSize, height: innerDiscSize }}
      >
        <span
          className={`font-extrabold leading-tight text-[#0F172A] ${
            centerSubtitle ? 'text-[15.5px]' : 'text-[13px]'
          }`}
        >
          {centerTitle}
        </span>
        {centerSubtitle && (
          <span className="mt-0.5 text-[10px] font-medium text-[#64748B]">
            {centerSubtitle}
          </span>
        )}
      </div>
    </div>
  );
}

function PentagonRadarChart({
  values,
}: {
  values: [number, number, number, number, number];
}) {
  const cx = 122;
  const cy = 92;
  const maxR = 56;
  const labels = [
    { text: 'Cuentas', dx: 0, dy: -11, anchor: 'middle' as const },
    { text: 'Ahorro', dx: 9, dy: 3, anchor: 'start' as const },
    { text: 'Inversión', dx: 7, dy: 12, anchor: 'start' as const },
    { text: 'Caja Digital', dx: -7, dy: 12, anchor: 'end' as const },
    { text: 'Retornos', dx: -9, dy: 3, anchor: 'end' as const },
  ];

  const getPoint = (axisIdx: number, ratio: number) => {
    const angleRad = ((-90 + axisIdx * 72) * Math.PI) / 180;
    return {
      x: cx + Math.cos(angleRad) * maxR * ratio,
      y: cy + Math.sin(angleRad) * maxR * ratio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = values.map((v, i) => getPoint(i, v));
  const dataPolygon = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox="0 0 244 176" className="h-auto w-full max-w-[238px]">
      {/* Anillos pentagonales concéntricos */}
      {rings.map((ring) => {
        const pts = [0, 1, 2, 3, 4]
          .map((i) => {
            const p = getPoint(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            stroke="#DCE5F1"
            strokeWidth="1"
          />
        );
      })}

      {/* Ejes radiales desde el centro */}
      {[0, 1, 2, 3, 4].map((i) => {
        const outer = getPoint(i, 1);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={outer.x}
            y2={outer.y}
            stroke="#E5ECF5"
            strokeWidth="1"
          />
        );
      })}

      {/* Polígono relleno cyan-teal translúcido */}
      <polygon
        points={dataPolygon}
        fill="rgba(6, 182, 212, 0.22)"
        stroke="#0891B2"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Puntos en los 5 vértices */}
      {dataPoints.map((pt, idx) => (
        <circle
          key={idx}
          cx={pt.x}
          cy={pt.y}
          r="2.8"
          fill="#142238"
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
      ))}

      {/* Etiquetas perimetrales */}
      {labels.map((lbl, idx) => {
        const outer = getPoint(idx, 1);
        return (
          <text
            key={lbl.text}
            x={outer.x + lbl.dx}
            y={outer.y + lbl.dy}
            textAnchor={lbl.anchor}
            className="fill-[#64748B] text-[8.8px] font-semibold"
          >
            {lbl.text}
          </text>
        );
      })}
    </svg>
  );
}
