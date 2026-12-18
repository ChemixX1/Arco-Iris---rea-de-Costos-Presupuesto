import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Settings,
} from 'lucide-react';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { WindowControls } from './WindowControls';
import { HomeFinanceDashboard } from './HomeFinanceDashboard';
import { QuotesView } from './quotes/QuotesView';
import type { AuthenticatedUser } from './LoginView';
import {
  FICTITIOUS_FINANCE_KPIS,
  FICTITIOUS_PROJECTS,
  INITIAL_ORDER_REPORTS,
  type OrderReportRow,
  type SidebarSectionId,
} from '../data/mockMenuData';

interface HomeMenuViewProps {
  user: AuthenticatedUser;
  onLogout: () => void;
}

export function HomeMenuView({ user, onLogout }: HomeMenuViewProps) {
  const [activeNav, setActiveNav] = useState<SidebarSectionId>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [reports, setReports] = useState<OrderReportRow[]>(INITIAL_ORDER_REPORTS);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activePopover, setActivePopover] = useState<'settings' | 'notifications' | null>(null);

  useEffect(() => {
    window.electronAPI?.setTitleBar({
      color: '#FFFFFF',
      symbolColor: '#111111',
    });
  }, []);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 2600);
  };

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.customer.toLowerCase().includes(q) ||
        r.orderNumber.toLowerCase().includes(q) ||
        r.address.toLowerCase().includes(q)
    );
  }, [reports, searchQuery]);

  const handleToggleReportStatus = (reportId: string) => {
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? { ...r, status: r.status === 'Completed' ? 'Pending' : 'Completed' }
          : r
      )
    );
  };

  return (
    <div
      className="relative flex h-screen w-screen overflow-hidden bg-[#FFFFFF] text-[#111111] select-none"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      {/* Controles nativos de ventana sin marco adaptados a fondo blanco puro */}
      <WindowControls tone="light" />

      {/* Notificación flotante interactiva en tema claro */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-neutral-200 bg-white/95 px-4 py-2 text-[12px] font-medium text-neutral-900 shadow-[0_10px_28px_rgba(15,23,42,0.12)] backdrop-blur-md"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#2EAD4B]" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contenedor principal sin marcos ocupando el 100% del ancho y alto en blanco puro (#FFFFFF) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex h-full w-full overflow-hidden bg-[#FFFFFF]"
      >
        {/* ==================== COLUMNA 1: SIDEBAR COLAPSABLE CON RIEL DE ÍCONOS MÁS ALTO Y GRANDE ==================== */}
        <aside
          className={`app-no-drag relative flex shrink-0 flex-col justify-between border-r border-neutral-200/85 bg-[#FAFAFC] py-5 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSidebarCollapsed ? 'w-[96px]' : 'w-[222px] lg:w-[242px]'
          }`}
        >
          {/* CONTENEDOR / MARCA DE AGUA EN EL CENTRO-DERECHA DEL PANEL IZQUIERDO PARA OCULTAR/MOSTRAR OPCIONES */}
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            title={
              isSidebarCollapsed
                ? 'Mostrar panel de opciones'
                : 'Ocultar panel de opciones'
            }
            aria-label={
              isSidebarCollapsed
                ? 'Mostrar panel de opciones'
                : 'Ocultar panel de opciones'
            }
            className="group absolute top-1/2 right-0 z-30 flex h-[74px] w-[19px] -translate-y-1/2 cursor-pointer flex-col items-center justify-center gap-1 rounded-l-2xl border-y border-l border-neutral-300/45 bg-[#E6EAF0]/45 text-neutral-500/60 backdrop-blur-[2px] transition-all duration-200 hover:w-[23px] hover:border-[#EB5342]/35 hover:bg-[#E8ECF2]/95 hover:text-[#EB5342] hover:shadow-[-3px_4px_12px_rgba(15,23,42,0.07)] focus:outline-none"
          >
            <span className="h-2.5 w-[2px] rounded-full bg-current opacity-35 transition-opacity group-hover:opacity-70" />
            {isSidebarCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            )}
            <span className="h-2.5 w-[2px] rounded-full bg-current opacity-35 transition-opacity group-hover:opacity-70" />
          </button>

          {/* Logo corporativo superior (versión completa o emblema compacto en modo solo-íconos) */}
          <div
            className={`flex flex-col pt-1 transition-all duration-300 ${
              isSidebarCollapsed ? 'items-start pl-[9px]' : 'items-center px-3'
            }`}
          >
            {isSidebarCollapsed ? (
              <ArcoIrisLogo
                variant="default"
                compact
                className="h-auto w-[56px] transition-all duration-300"
              />
            ) : (
              <ArcoIrisLogo
                variant="default"
                className="h-auto w-[166px] transition-all duration-300 lg:w-[184px]"
              />
            )}
          </div>

          {/* CONTENEDOR CENTRAL DE ÍCONOS MÁS GRANDE Y MÁS ALTO (RIEL ORGÁNICO CURVO GRIS PERLA) */}
          <div className="relative my-2.5 flex max-h-[660px] min-h-[340px] flex-1 flex-col justify-center py-11 lg:py-14">
            <svg
              viewBox="0 0 74 560"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-y-0 left-0 h-full w-[74px]"
            >
              <path
                d="M 0,0 C 0,32 74,28 74,68 L 74,492 C 74,532 0,528 0,560 Z"
                fill="#E8EBF0"
              />
            </svg>

            <nav className="relative z-10 flex h-full flex-col justify-between py-2">
              {/* Opción 1: Inicio / Dashboard */}
              <SidebarNavRow
                active={activeNav === 'dashboard'}
                collapsed={isSidebarCollapsed}
                label="Inicio"
                onClick={() => setActiveNav('dashboard')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[23px] w-[23px]" fill="currentColor">
                    <rect x="3" y="3" width="8" height="9.5" rx="2.2" />
                    <rect x="13" y="3" width="8" height="6" rx="2.2" />
                    <rect x="3" y="14.5" width="8" height="6.5" rx="2.2" />
                    <rect x="13" y="11" width="8" height="10" rx="2.2" />
                  </svg>
                }
              />

              <SidebarNavRow
                active={activeNav === 'quotes'}
                collapsed={isSidebarCollapsed}
                label="Cotizaciones"
                onClick={() => setActiveNav('quotes')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
                    <path d="M4 4.75A2.75 2.75 0 0 1 6.75 2h7.1L20 8.15v11.1A2.75 2.75 0 0 1 17.25 22H6.75A2.75 2.75 0 0 1 4 19.25Z" />
                    <path d="M14 2.8V7a1.3 1.3 0 0 0 1.3 1.3h4.2" fill="#E8EBF0" />
                    <path d="M14.25 10.3h-3.5a1.7 1.7 0 1 0 0 3.4h2.5a1.7 1.7 0 1 1 0 3.4h-3.7M12 8.7v1.6m0 6.8v1.6" fill="none" stroke="#E8EBF0" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                }
              />

              {/* Opción 2: Órdenes */}
              <SidebarNavRow
                active={activeNav === 'orders'}
                collapsed={isSidebarCollapsed}
                label="Órdenes"
                onClick={() => setActiveNav('orders')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[23px] w-[23px]" fill="none">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="currentColor" />
                    <rect x="7" y="7.5" width="10" height="2" rx="1" fill="#E8EBF0" />
                    <rect x="7" y="11.5" width="6.5" height="1.8" rx="0.9" fill="#E8EBF0" />
                    <rect x="7" y="15" width="8.5" height="1.8" rx="0.9" fill="#E8EBF0" />
                  </svg>
                }
              />

              {/* Opción 3: Proyectos / Sedes */}
              <SidebarNavRow
                active={activeNav === 'projects'}
                collapsed={isSidebarCollapsed}
                label="Proyectos"
                onClick={() => setActiveNav('projects')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[24px] w-[24px]" fill="none">
                    <path
                      d="M12 3.2C8.96 3.2 6.5 5.62 6.5 8.6C6.5 12.45 12 17.6 12 17.6C12 17.6 17.5 12.45 17.5 8.6C17.5 5.62 15.04 3.2 12 3.2Z"
                      fill="currentColor"
                    />
                    <circle cx="12" cy="8.5" r="2.2" fill="#E8EBF0" />
                    <ellipse
                      cx="12"
                      cy="18.6"
                      rx="6.8"
                      ry="2.1"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    />
                  </svg>
                }
              />

              {/* Opción 4: Finanzas / Presupuesto */}
              <SidebarNavRow
                active={activeNav === 'finance'}
                collapsed={isSidebarCollapsed}
                label="Finanzas"
                onClick={() => setActiveNav('finance')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[23px] w-[23px]" fill="none">
                    <rect x="3" y="5" width="18" height="4.2" rx="2" fill="currentColor" />
                    <rect x="5.5" y="7.5" width="13" height="12.5" rx="2.4" fill="currentColor" />
                    <rect x="8.2" y="11" width="4.5" height="3" rx="0.8" fill="#E8EBF0" />
                    <circle cx="15.3" cy="16" r="1.2" fill="#E8EBF0" />
                  </svg>
                }
              />

              {/* Opción 5: Salir / Cerrar sesión */}
              <SidebarNavRow
                active={false}
                collapsed={isSidebarCollapsed}
                label="Salir"
                onClick={onLogout}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[23px] w-[23px]" fill="none">
                    <path
                      d="M5 4.5C5 3.67 5.67 3 6.5 3H13.5C14.33 3 15 3.67 15 4.5V8H13V5H7V19H13V16H15V19.5C15 20.33 14.33 21 13.5 21H6.5C5.67 21 5 20.33 5 19.5V4.5Z"
                      fill="currentColor"
                    />
                    <path
                      d="M16.2 8.5L20.2 12L16.2 15.5V13H10.5V11H16.2V8.5Z"
                      fill="currentColor"
                    />
                  </svg>
                }
              />
            </nav>
          </div>

          {/* Botones circulares inferiores (Configuración y Notificaciones) adaptables al colapso */}
          <div
            className={`relative flex transition-all duration-300 ${
              isSidebarCollapsed
                ? 'flex-col items-start gap-2.5 pl-[18px]'
                : 'flex-row items-center gap-3.5 pl-6'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setActivePopover((prev) => (prev === 'settings' ? null : 'settings'))
              }
              title="Configuración"
              aria-label="Configuración"
              className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border border-[#FFD8D2] bg-[#FFF1EE] text-[#D94636] transition hover:scale-105 hover:bg-[#FFE3DD]"
            >
              <Settings className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              onClick={() =>
                setActivePopover((prev) =>
                  prev === 'notifications' ? null : 'notifications'
                )
              }
              title="Notificaciones"
              aria-label="Notificaciones"
              className="relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border border-[#FFD8D2] bg-[#FFF1EE] text-[#D94636] transition hover:scale-105 hover:bg-[#FFE3DD]"
            >
              <Bell className="h-[17px] w-[17px]" />
              <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#EB5342]" />
            </button>

            {/* Popover ficticio para Configuración o Notificaciones en blanco puro */}
            <AnimatePresence>
              {activePopover && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="absolute bottom-12 left-4 z-50 w-[225px] rounded-2xl border border-neutral-200 bg-white p-3.5 text-[11.5px] text-neutral-900 shadow-[0_14px_34px_rgba(15,23,42,0.14)]"
                >
                  {activePopover === 'settings' ? (
                    <div className="space-y-2">
                      <p className="font-bold text-neutral-900">Sesión Activa</p>
                      <p className="text-neutral-500">
                        Usuario:{' '}
                        <span className="font-semibold text-neutral-900">
                          {user.username}
                        </span>
                      </p>
                      <p className="text-neutral-500">Área: Costos &amp; Presupuesto</p>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePopover(null);
                          triggerToast('Preferencias ficticias sincronizadas');
                        }}
                        className="mt-1 w-full cursor-pointer rounded-full bg-[#EB5342] py-1.5 text-[11px] font-semibold text-white hover:bg-[#DF4737]"
                      >
                        Sincronizar Catálogo
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="font-bold text-neutral-900">Alertas Recientes (2)</p>
                      <div className="rounded-xl bg-neutral-100 p-2 text-[11px] text-neutral-700">
                        • Partida Concreto f’c 280 actualizada hace 12 min.
                      </div>
                      <div className="rounded-xl bg-neutral-100 p-2 text-[11px] text-neutral-700">
                        • Orden #1098 aprobada en Planta Norte.
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </aside>

        {/* ==================== COLUMNA PRINCIPAL EN BLANCO PURO (#FFFFFF) ==================== */}
        <main className="app-no-drag light-scroll flex min-w-0 flex-1 flex-col overflow-y-auto bg-[#FFFFFF] px-6 pt-9 pb-5 lg:px-8">
          {/* VISTA PRINCIPAL DE INICIO: NUEVO DASHBOARD FINANCIERO EN BLANCO */}
          {activeNav === 'dashboard' && <HomeFinanceDashboard />}
          <QuotesView active={activeNav === 'quotes'} />

          {/* VISTAS SECUNDARIAS DEL MENÚ LATERAL */}
          {activeNav !== 'dashboard' && activeNav !== 'quotes' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex h-[42px] w-full max-w-[460px] items-center rounded-full border border-neutral-200 bg-[#F8F9FB] pr-1.5 pl-5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] transition focus-within:border-[#EB5342] focus-within:bg-white">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar orden, responsable o proyecto..."
                  className="w-full bg-transparent text-[12.5px] text-neutral-900 placeholder-neutral-400 outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery) {
                      triggerToast(`Filtrando resultados para "${searchQuery}"`);
                    }
                  }}
                  aria-label="Buscar"
                  className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition hover:bg-neutral-800"
                >
                  <Search className="h-[14px] w-[14px]" strokeWidth={2.2} />
                </button>
              </div>

              <div className="hidden items-center gap-2 rounded-full border border-neutral-200 bg-[#F8F9FB] px-3.5 py-1.5 text-[11.5px] md:flex">
                <span className="h-2 w-2 rounded-full bg-[#2EAD4B]" />
                <span className="text-neutral-500">Usuario:</span>
                <span className="font-bold text-neutral-900">{user.username}</span>
              </div>
            </div>
          )}

          {activeNav === 'orders' && (
            <div className="flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[20px] font-bold text-[#111111]">
                    Bandeja Ficticia de Órdenes &amp; Requerimientos
                  </h2>
                  <p className="text-[12px] text-neutral-500">
                    Historial simulado de órdenes de costo directo e indirecto (clic en el estado para cambiarlo).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('dashboard')}
                  className="cursor-pointer rounded-full bg-[#EB5342] px-4 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#DF4737]"
                >
                  Volver a Inicio
                </button>
              </div>

              <div className="grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 rounded-full border border-neutral-200/70 bg-[#F3F4F7] px-5 py-2.5 text-[11.5px] font-semibold text-neutral-600">
                <span>Responsable</span>
                <span>N° de Orden</span>
                <span>Ubicación</span>
                <span className="text-right">Monto</span>
                <span className="text-right">Estado</span>
              </div>

              <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200/85 bg-[#FFFFFF] px-2 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
                {filteredReports.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 px-4 py-3 text-[12px] hover:bg-neutral-50/80"
                  >
                    <div className="flex items-center gap-2.5">
                      <ReportAvatar
                        bg={row.avatarBg}
                        accent={row.avatarAccent}
                        initials={row.initials}
                      />
                      <span className="font-semibold text-[#111111]">{row.customer}</span>
                    </div>
                    <span className="text-neutral-500">{row.orderNumber}</span>
                    <span className="text-neutral-500">{row.address}</span>
                    <span className="text-right font-semibold text-[#111111]">
                      ${row.amount.toFixed(2)}
                    </span>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleToggleReportStatus(row.id)}
                        className={`min-w-[86px] cursor-pointer rounded-full px-3 py-1 text-[10.5px] font-semibold text-white ${
                          row.status === 'Completed' ? 'bg-[#2EAD4B]' : 'bg-[#E59A38]'
                        }`}
                      >
                        {row.status === 'Completed' ? 'Completado' : 'Pendiente'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeNav === 'projects' && (
            <div className="flex-1 space-y-4">
              <div>
                <h2 className="text-[20px] font-bold text-[#111111]">
                  Proyectos &amp; Frentes Activos (Datos Ficticios)
                </h2>
                <p className="text-[12px] text-neutral-500">
                  Centros de costo simulados para Arco Iris Maquiservicios.
                </p>
              </div>

              <div className="grid gap-4">
                {FICTITIOUS_PROJECTS.map((proj) => {
                  const pct = Math.round((proj.executed / proj.budget) * 100);
                  return (
                    <div
                      key={proj.id}
                      className="rounded-[20px] border border-neutral-200/90 bg-[#FFFFFF] p-5 shadow-[0_8px_22px_rgba(15,23,42,0.05)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="rounded-full bg-[#EB5342]/12 px-2.5 py-0.5 text-[10.5px] font-bold text-[#EB5342]">
                            {proj.code}
                          </span>
                          <h3 className="mt-1.5 text-[15.5px] font-bold text-[#111111]">
                            {proj.name}
                          </h3>
                          <p className="text-[11.5px] text-neutral-500">
                            {proj.location} · Resp: {proj.manager}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#2EAD4B]/12 px-3 py-1 text-[11px] font-semibold text-[#1E8E38]">
                          {proj.status}
                        </span>
                      </div>

                      <div className="mt-4">
                        <div className="mb-1.5 flex justify-between text-[11.5px]">
                          <span className="text-neutral-500">
                            Ejecutado:{' '}
                            <strong className="text-[#111111]">
                              ${proj.executed.toLocaleString()}
                            </strong>{' '}
                            / ${proj.budget.toLocaleString()}
                          </span>
                          <span className="font-bold text-[#EB5342]">{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#EB5342] to-[#F59E0B]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeNav === 'finance' && (
            <div className="flex-1 space-y-5">
              <div>
                <h2 className="text-[20px] font-bold text-[#111111]">
                  Resumen Financiero &amp; Control Presupuestal (Ficticio)
                </h2>
                <p className="text-[12px] text-neutral-500">
                  Indicadores preliminares de muestra para el Área de Costos &amp; Presupuesto.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4">
                {FICTITIOUS_FINANCE_KPIS.map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-[20px] border border-neutral-200/90 bg-[#FFFFFF] p-4 shadow-[0_8px_22px_rgba(15,23,42,0.05)]"
                  >
                    <p className="text-[11.5px] text-neutral-500">{kpi.label}</p>
                    <p className="mt-2 text-[20px] font-extrabold text-[#111111]">
                      {kpi.amount}
                    </p>
                    <span
                      className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                        kpi.positive
                          ? 'bg-[#2EAD4B]/12 text-[#1E8E38]'
                          : 'bg-[#E59A38]/15 text-[#B45309]'
                      }`}
                    >
                      {kpi.trend}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-[22px] border border-neutral-200/90 bg-[#FFFFFF] p-5 shadow-[0_8px_22px_rgba(15,23,42,0.05)]">
                <h3 className="text-[14.5px] font-bold text-[#111111]">
                  Distribución Ficticia por Rubro
                </h3>
                <div className="mt-4 space-y-3.5 text-[12px]">
                  {[
                    { name: 'Horas Máquina & Equipos Pesados', pct: 46, color: '#EB5342' },
                    { name: 'Concreto, Agregados & Acero', pct: 32, color: '#F59E0B' },
                    { name: 'Combustible & Logística de Obra', pct: 22, color: '#2EAD4B' },
                  ].map((bar) => (
                    <div key={bar.name}>
                      <div className="mb-1 flex justify-between">
                        <span className="text-neutral-600">{bar.name}</span>
                        <span className="font-bold text-[#111111]">{bar.pct}%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </motion.div>
    </div>
  );
}

interface SidebarNavRowProps {
  active: boolean;
  collapsed: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

function SidebarNavRow({
  active,
  collapsed,
  label,
  icon,
  onClick,
}: SidebarNavRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className="group relative flex w-full cursor-pointer items-center rounded-lg py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-600"
    >
      {/* Ícono centrado exactamente dentro del riel gris perla ampliado de 74px */}
      <div
        className={`flex w-[74px] shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-110 ${
          active ? 'text-[#EB5342]' : 'text-[#27272A] group-hover:text-[#000000]'
        }`}
      >
        {icon}
      </div>

      {/* Punto indicador coral incrustado justo sobre el borde del riel de 74px */}
      {active && (
        <motion.span
          layoutId="sidebar-rail-dot"
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className="absolute left-[74px] flex h-[14px] w-[14px] -translate-x-1/2 items-center justify-center rounded-full bg-[#FAFAFC]"
        >
          <span className="h-[6.5px] w-[6.5px] rounded-full bg-[#EB5342] shadow-[0_0_8px_rgba(235,83,66,0.65)]" />
        </motion.span>
      )}

      {/* Etiqueta a la derecha del riel (se oculta suavemente al colapsar a solo íconos) */}
      <span
        className={`overflow-hidden whitespace-nowrap text-[13px] transition-all duration-250 ${
          collapsed
            ? 'pointer-events-none max-w-0 pl-0 opacity-0'
            : 'max-w-[140px] pl-5 opacity-100'
        } ${
          active
            ? 'font-semibold text-[#EB5342]'
            : 'font-medium text-neutral-500 group-hover:text-[#111111]'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

function ReportAvatar({
  bg,
  accent,
  initials,
}: {
  bg: string;
  accent: string;
  initials: string;
}) {
  return (
    <div
      title={initials}
      className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200/80 shadow-2xs"
      style={{ backgroundColor: bg }}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
        <path
          d="M7 30C7.8 24.4 11.4 21.5 16 21.5C20.6 21.5 24.2 24.4 25 30H7Z"
          fill={accent}
        />
        <circle cx="16" cy="13.2" r="5.3" fill="#FDE2C4" />
        <path
          d="M10.7 12.6C10.7 9.4 13.1 7.3 16.2 7.3C19.2 7.3 21.3 9.3 21.3 12.2C19.8 10.9 18 10.5 15.8 10.7C13.6 10.9 12 11.6 10.7 12.6Z"
          fill="#1F2937"
        />
      </svg>
    </div>
  );
}
