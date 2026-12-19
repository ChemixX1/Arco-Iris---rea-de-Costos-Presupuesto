import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Settings,
  FilePenLine,
  LogOut,
} from 'lucide-react';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import './sidebar.css';
import profileIcon from '../assets/profile-eye.jpeg';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { WindowControls } from './WindowControls';
import { HomeFinanceDashboard } from './HomeFinanceDashboard';
import { QuotesView } from './quotes/QuotesView';
import type { AuthenticatedUser } from './LoginView';
import {
  FICTITIOUS_PROJECTS,
  INITIAL_ORDER_REPORTS,
  type OrderReportRow,
  type SidebarSectionId,
} from '../data/mockMenuData';

const FormatsView = lazy(() => import('./formats/FormatsView').then(m => ({ default: m.FormatsView })));

interface HomeMenuViewProps {
  user: AuthenticatedUser;
  onLogout: () => void;
}

/* ==================== TRAZOS VECTORIALES EXACTOS EXTRAÍDOS DEL SVG DEL PANEL ==================== */

interface NavModuleItem {
  id: SidebarSectionId;
  label: string;
  renderIcon: (className?: string) => React.ReactNode;
}

const COSTS_AREA = 'Área de Costos Y  Presupuesto';
const EMPTY_AREA_SLOTS = 4;

const NAV_MODULES: NavModuleItem[] = [
  {
    id: 'dashboard',
    label: 'Inicio',
    renderIcon: (className = 'h-[19px] w-[22px]') => (
      <svg viewBox="120.4 100 25.7 20.1" className={className} fill="currentColor" aria-hidden="true">
        <path d="M132.924 105.401L124.958 111.961V119.042C124.958 119.225 125.031 119.401 125.161 119.531C125.291 119.66 125.466 119.733 125.65 119.733L130.491 119.721C130.674 119.72 130.849 119.646 130.978 119.517C131.107 119.387 131.179 119.212 131.179 119.029V114.894C131.179 114.711 131.252 114.535 131.381 114.406C131.511 114.276 131.687 114.203 131.87 114.203H134.635C134.819 114.203 134.994 114.276 135.124 114.406C135.254 114.535 135.326 114.711 135.326 114.894V119.026C135.326 119.117 135.344 119.207 135.378 119.292C135.413 119.376 135.464 119.452 135.528 119.516C135.592 119.581 135.669 119.632 135.753 119.667C135.837 119.702 135.927 119.72 136.018 119.72L140.857 119.733C141.041 119.733 141.216 119.66 141.346 119.531C141.476 119.401 141.549 119.225 141.549 119.042V111.957L133.585 105.401C133.491 105.325 133.375 105.284 133.254 105.284C133.134 105.284 133.018 105.325 132.924 105.401ZM145.506 109.86L141.894 106.883V100.899C141.894 100.761 141.84 100.629 141.742 100.532C141.645 100.435 141.513 100.38 141.376 100.38H138.956C138.819 100.38 138.687 100.435 138.59 100.532C138.493 100.629 138.438 100.761 138.438 100.899V104.036L134.57 100.853C134.199 100.548 133.733 100.381 133.252 100.381C132.772 100.381 132.306 100.548 131.935 100.853L120.998 109.86C120.946 109.903 120.903 109.957 120.871 110.017C120.839 110.077 120.819 110.143 120.813 110.211C120.806 110.278 120.813 110.347 120.833 110.412C120.853 110.477 120.886 110.538 120.929 110.59L122.031 111.929C122.074 111.982 122.128 112.026 122.188 112.058C122.248 112.09 122.314 112.109 122.382 112.116C122.45 112.123 122.518 112.116 122.583 112.096C122.648 112.076 122.709 112.043 122.762 112L132.924 103.629C133.018 103.554 133.134 103.513 133.254 103.513C133.375 103.513 133.491 103.554 133.585 103.629L143.748 112C143.8 112.043 143.861 112.076 143.926 112.096C143.991 112.116 144.059 112.123 144.127 112.116C144.195 112.11 144.261 112.09 144.321 112.058C144.381 112.027 144.434 111.983 144.478 111.931L145.579 110.591C145.623 110.539 145.655 110.478 145.675 110.412C145.695 110.347 145.702 110.278 145.695 110.21C145.688 110.142 145.668 110.076 145.635 110.016C145.603 109.956 145.559 109.903 145.506 109.86Z" />
      </svg>
    ),
  },
  {
    id: 'quotes',
    label: 'Cotizaciones',
    renderIcon: (className = 'h-[20px] w-[19px]') => (
      <svg viewBox="124.8 164.6 19.6 20.9" className={className} fill="currentColor" aria-hidden="true">
        <path d="M125.167 167.25C125.167 166.653 125.414 166.081 125.853 165.659C126.293 165.237 126.889 165 127.51 165H139.49C139.797 165 140.102 165.058 140.387 165.171C140.671 165.284 140.929 165.45 141.147 165.659C141.365 165.868 141.537 166.116 141.655 166.389C141.773 166.662 141.833 166.955 141.833 167.25V176.833C141.253 176.611 140.635 176.498 140.01 176.5H136.365C135.333 176.5 134.328 176.809 133.489 177.384C132.65 177.96 132.019 178.772 131.684 179.709C131.349 180.645 131.328 181.658 131.622 182.607C131.917 183.556 132.513 184.392 133.327 185H127.51C126.889 185 126.293 184.763 125.853 184.341C125.414 183.919 125.167 183.347 125.167 182.75V167.25ZM137.927 169H129.073C128.866 169 128.667 169.079 128.521 169.22C128.374 169.36 128.292 169.551 128.292 169.75C128.292 169.949 128.374 170.14 128.521 170.28C128.667 170.421 128.866 170.5 129.073 170.5H137.927C138.134 170.5 138.333 170.421 138.48 170.28C138.626 170.14 138.708 169.949 138.708 169.75C138.708 169.551 138.626 169.36 138.48 169.22C138.333 169.079 138.134 169 137.927 169ZM137.927 174H129.073C128.866 174 128.667 174.079 128.521 174.22C128.374 174.36 128.292 174.551 128.292 174.75C128.292 174.949 128.374 175.14 128.521 175.28C128.667 175.421 128.866 175.5 129.073 175.5H137.927C138.134 175.5 138.333 175.421 138.48 175.28C138.626 175.14 138.708 174.949 138.708 174.75C138.708 174.551 138.626 174.36 138.48 174.22C138.333 174.079 138.134 174 137.927 174ZM143.917 181.25C143.917 180.255 143.505 179.302 142.773 178.598C142.04 177.895 141.046 177.5 140.01 177.5L139.904 177.507C139.708 177.533 139.53 177.629 139.405 177.777C139.28 177.924 139.218 178.112 139.231 178.301C139.245 178.491 139.333 178.668 139.477 178.798C139.622 178.928 139.813 179 140.01 179L140.171 179.005C140.778 179.044 141.346 179.308 141.754 179.741C142.162 180.175 142.378 180.743 142.357 181.327C142.336 181.911 142.08 182.464 141.642 182.869C141.204 183.275 140.619 183.501 140.01 183.5L140.007 183.505L139.901 183.512C139.704 183.538 139.525 183.635 139.4 183.783C139.275 183.931 139.214 184.119 139.228 184.309C139.243 184.499 139.332 184.677 139.478 184.806C139.623 184.935 139.815 185.007 140.014 185.005V185L140.222 184.995C141.22 184.943 142.159 184.526 142.847 183.829C143.534 183.133 143.917 182.21 143.917 181.25ZM137.146 178.25C137.146 178.051 137.064 177.86 136.917 177.72C136.771 177.579 136.572 177.5 136.365 177.5L136.156 177.505C135.139 177.555 134.182 177.986 133.49 178.704C132.798 179.423 132.426 180.372 132.453 181.35C132.48 182.328 132.904 183.257 133.635 183.939C134.366 184.621 135.346 185.002 136.365 185L136.471 184.993C136.667 184.967 136.846 184.871 136.97 184.723C137.095 184.576 137.157 184.388 137.144 184.199C137.13 184.009 137.042 183.832 136.898 183.702C136.753 183.572 136.563 183.5 136.365 183.5L136.204 183.495C135.597 183.456 135.03 183.192 134.622 182.759C134.214 182.325 133.997 181.757 134.018 181.173C134.039 180.589 134.295 180.036 134.733 179.631C135.171 179.225 135.756 178.999 136.365 179L136.471 178.993C136.658 178.968 136.829 178.88 136.953 178.743C137.078 178.606 137.146 178.431 137.146 178.25ZM140.792 181.25C140.792 181.051 140.709 180.86 140.563 180.72C140.416 180.579 140.218 180.5 140.01 180.5H136.365L136.258 180.507C136.062 180.533 135.884 180.629 135.759 180.777C135.634 180.924 135.572 181.112 135.585 181.301C135.599 181.491 135.687 181.668 135.832 181.798C135.976 181.928 136.167 182 136.365 182H140.01L140.117 181.993C140.304 181.968 140.475 181.88 140.599 181.743C140.723 181.606 140.792 181.431 140.792 181.25Z" />
      </svg>
    ),
  },
  {
    id: 'orders',
    label: 'Órdenes',
    renderIcon: (className = 'h-[19px] w-[20px]') => (
      <svg viewBox="124.3 223.4 21 19.2" className={className} fill="currentColor" aria-hidden="true">
        <path d="M141.237 223.83L136.652 227.956V238.044L141.237 233.917V223.83ZM129.774 226.581C127.985 226.581 126.06 226.948 124.73 227.956V241.4C124.73 241.629 124.959 241.859 125.189 241.859C125.28 241.859 125.326 241.794 125.418 241.794C126.656 241.198 128.444 240.795 129.774 240.795C131.562 240.795 133.488 241.162 134.817 242.17C136.055 241.391 138.302 240.795 139.861 240.795C141.374 240.795 142.933 241.079 144.217 241.767C144.309 241.813 144.355 241.794 144.446 241.794C144.676 241.794 144.905 241.565 144.905 241.336V227.956C144.355 227.544 143.759 227.268 143.071 227.039V239.419C142.062 239.098 140.962 238.961 139.861 238.961C138.302 238.961 136.055 239.557 134.817 240.336V227.956C133.488 226.948 131.562 226.581 129.774 226.581Z" />
      </svg>
    ),
  },
  {
    id: 'projects',
    label: 'Proyectos',
    renderIcon: (className = 'h-[19px] w-[19px]') => (
      <svg viewBox="128.4 475.3 16.9 18.3" className={className} fill="currentColor" aria-hidden="true">
        <path d="M130.052 477.136C130.219 476.468 130.303 476.135 130.551 475.941C130.801 475.747 131.145 475.747 131.832 475.747H141.806C142.494 475.747 142.838 475.747 143.087 475.941C143.335 476.135 143.419 476.468 143.586 477.136L144.689 481.551C144.778 481.906 144.823 482.083 144.813 482.228C144.801 482.411 144.734 482.586 144.621 482.73C144.508 482.874 144.355 482.982 144.18 483.038C144.043 483.083 143.856 483.083 143.481 483.083C142.992 483.083 142.747 483.083 142.543 483.035C142.259 482.969 141.995 482.837 141.773 482.648C141.551 482.46 141.377 482.222 141.265 481.953C141.183 481.759 141.144 481.522 141.066 481.052C141.044 480.92 141.033 480.854 141.02 480.836C141.012 480.824 141.001 480.815 140.988 480.808C140.975 480.802 140.96 480.798 140.946 480.798C140.931 480.798 140.917 480.802 140.904 480.808C140.891 480.815 140.88 480.824 140.872 480.836C140.859 480.854 140.848 480.919 140.826 481.052L140.752 481.5L140.735 481.592C140.657 482.004 140.439 482.377 140.119 482.648C139.799 482.92 139.396 483.073 138.976 483.083H138.789C138.353 483.073 137.935 482.908 137.61 482.618C137.285 482.328 137.073 481.932 137.014 481.5L136.939 481.051C136.917 480.92 136.906 480.854 136.894 480.836C136.885 480.824 136.874 480.815 136.861 480.808C136.848 480.802 136.834 480.798 136.819 480.798C136.805 480.798 136.79 480.802 136.778 480.808C136.765 480.815 136.753 480.824 136.745 480.836C136.732 480.854 136.721 480.919 136.699 481.052L136.625 481.5L136.608 481.592C136.53 482.004 136.313 482.377 135.993 482.648C135.672 482.92 135.269 483.073 134.849 483.083H134.662C134.243 483.073 133.839 482.92 133.519 482.648C133.199 482.377 132.982 482.004 132.903 481.592L132.887 481.5L132.813 481.051C132.791 480.92 132.78 480.854 132.767 480.836C132.758 480.824 132.747 480.815 132.734 480.808C132.721 480.802 132.707 480.798 132.693 480.798C132.678 480.798 132.664 480.802 132.651 480.808C132.638 480.815 132.627 480.824 132.618 480.836C132.605 480.854 132.594 480.919 132.572 481.052C132.494 481.523 132.455 481.758 132.373 481.953C132.262 482.222 132.088 482.46 131.866 482.648C131.644 482.836 131.38 482.969 131.097 483.035C130.892 483.083 130.648 483.083 130.158 483.083C129.783 483.083 129.596 483.083 129.458 483.038C129.284 482.982 129.13 482.874 129.018 482.73C128.905 482.586 128.838 482.411 128.825 482.228C128.816 482.083 128.86 481.906 128.949 481.551L130.052 477.136Z" />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M130.415 484.459C130.4 484.845 130.4 485.298 130.4 485.834V491.336C130.4 492.201 130.4 492.633 130.669 492.902C130.937 493.17 131.369 493.17 132.234 493.17H134.985V489.502C134.985 489.259 135.082 489.026 135.254 488.854C135.426 488.682 135.659 488.585 135.902 488.585H137.736C137.979 488.585 138.213 488.682 138.385 488.854C138.557 489.026 138.653 489.259 138.653 489.502V493.17H141.404C142.269 493.17 142.701 493.17 142.97 492.902C143.238 492.633 143.238 492.201 143.238 491.336V485.834C143.238 485.298 143.238 484.845 143.223 484.459C142.888 484.459 142.546 484.448 142.23 484.375C141.76 484.266 141.321 484.052 140.946 483.75C140.41 484.181 139.735 484.441 139.008 484.458L138.893 484.459H138.757C138.05 484.442 137.369 484.192 136.819 483.749C136.284 484.18 135.609 484.44 134.881 484.457L134.766 484.458H134.63C133.924 484.441 133.243 484.192 132.693 483.749C132.322 484.047 131.886 484.262 131.409 484.374C131.092 484.448 130.75 484.457 130.415 484.458"
        />
      </svg>
    ),
  },
  {
    id: 'formats',
    label: 'Formato',
    renderIcon: (className = 'h-5 w-5') => <FilePenLine className={className} aria-hidden="true" />,
  },
];

export function HomeMenuView({ user, onLogout }: HomeMenuViewProps) {
  const [activeNav, setActiveNav] = useState<SidebarSectionId>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const toggleLabel = isSidebarCollapsed ? 'Mostrar panel de opciones' : 'Ocultar panel de opciones';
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

  const [selection, setSelection] = useState(0);
  const [hasOpenedFormats, setHasOpenedFormats] = useState(false);
  const selectSection = (id: SidebarSectionId) => {
    if (id === 'formats') setHasOpenedFormats(true);
    setActiveNav(id);
    setSelection(value => value + 1);
    setActivePopover(null);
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
      className="relative flex h-screen w-screen overflow-hidden bg-[#EEF1F7] text-[#111111] select-none"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      {/* Halo ambiental superior izquierdo sutil adaptado a la paleta clara */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 115% at 6.08% 6.95%, rgba(235, 83, 66, 0.065) 0%, rgba(235, 83, 66, 0) 62%)',
        }}
      />


      {/* Notificación flotante interactiva en tema claro */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none fixed top-13 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-neutral-200 bg-white/95 px-4 py-2 text-[12px] font-medium text-neutral-900 shadow-[0_10px_28px_rgba(15,23,42,0.12)] backdrop-blur-md"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#2EAD4B]" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex h-full w-full overflow-hidden"
      >
        <aside className="app-no-drag home-sidebar" data-collapsed={isSidebarCollapsed}>
          <button
            type="button"
            className="sidebar-edge-tab"
            onClick={() => setIsSidebarCollapsed(prev => !prev)}
            aria-controls="explora-menu"
            aria-expanded={!isSidebarCollapsed}
            aria-label={toggleLabel}
            title={toggleLabel}
          >
            {isSidebarCollapsed ? <ChevronRight size={12} strokeWidth={2.4} /> : <ChevronLeft size={12} strokeWidth={2.4} />}
          </button>

          <div className="sidebar-shell">
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <nav className="sidebar-rail" aria-label="Áreas">
                <div className="sidebar-curve">
                  <button
                    type="button"
                    title={COSTS_AREA}
                    aria-label={COSTS_AREA}
                    aria-controls="explora-menu"
                    aria-expanded={!isSidebarCollapsed}
                    aria-current="true"
                    onClick={() => {
                      setIsSidebarCollapsed(false);
                      selectSection('quotes');
                    }}
                  >
                    <svg key={selection} className="sidebar-ring" viewBox="0 0 52 52" aria-hidden="true">
                      <defs>
                        <linearGradient id="menu-accent" x1="0" x2="0" y1="0" y2="1">
                          <stop stopColor="#1EE0CF" />
                          <stop offset="1" stopColor="#00B4D8" />
                        </linearGradient>
                      </defs>
                      <circle cx="26" cy="26" r="24" fill="none" stroke="url(#menu-accent)"
                        strokeWidth="3.8" strokeLinecap="round" pathLength="100" />
                    </svg>
                    <Calculator size={18} aria-hidden="true" />
                  </button>
                  {Array.from({ length: EMPTY_AREA_SLOTS }, (_, index) => (
                    <span key={index} className="sidebar-empty-area" aria-hidden="true" />
                  ))}
                </div>
              </nav>

              <div className="sidebar-options" id="explora-menu" inert={isSidebarCollapsed}>
                <h2 className="sidebar-heading" id="area-title">{COSTS_AREA}</h2>
                <nav className="dark-scroll sidebar-links" aria-labelledby="area-title">
                  {NAV_MODULES.map(mod => (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => selectSection(mod.id)}
                      aria-current={activeNav === mod.id ? 'page' : undefined}
                    >
                      {activeNav === mod.id && (
                        <motion.span
                          layoutId="explora-row-highlight"
                          className="absolute inset-0 -z-10 rounded-[6px] bg-white/[0.12] ring-1 ring-white/[0.08]"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        />
                      )}
                      <span className="flex w-[22px] shrink-0 justify-center">{mod.renderIcon('h-[17px] w-[18px]')}</span>
                      <span className="truncate">{mod.label}</span>
                    </button>
                  ))}
                </nav>
              </div>
            </div>

            <div className="sidebar-brand">
              <ArcoIrisLogo
                sidebarAnimated
                variant="onDark"
                compact={isSidebarCollapsed}
                className={isSidebarCollapsed ? 'w-12' : 'h-[86%] max-w-[92%]'}
              />
            </div>
          </div>

        </aside>

        {/* ==================== ÁREA DERECHA: BARRA SUPERIOR DE 46px + CONTENEDOR PRINCIPAL REDONDEADO (15px) ==================== */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#EEF1F7]">
          {/* Barra superior (height: 46px, siguiendo left: 359, height: 47 del diseño) */}
          <header
            className="relative z-30 flex h-[46px] w-full shrink-0 items-center border-b border-[#DFE4EE] bg-white"
            style={{
              fontFamily: "'Montserrat', 'Outfit', sans-serif",
            }}
          >
            <div className="app-drag-region h-full flex-1" />
            <div className="app-no-drag relative flex items-center gap-3.5">
              <div className="flex items-center gap-2.5">
                <img src={profileIcon} className="size-8" alt="" draggable={false} />
                <span className="text-[14px] font-medium tracking-[-0.01em] text-[#14171F]">
                  Hola! {user.displayName}
                </span>
              </div>

              <div className="ml-1 flex items-center gap-1.5 border-r border-[#E4E8F0] pr-3">
                <button
                  type="button"
                  onClick={() =>
                    setActivePopover((prev) =>
                      prev === 'notifications' ? null : 'notifications'
                    )
                  }
                  title="Notificaciones"
                  aria-label="Notificaciones"
                  className={`relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                    activePopover === 'notifications'
                      ? 'bg-[#F1F4F9] text-[#111317]'
                      : 'text-[#687080] hover:bg-[#F3F5FA] hover:text-[#111317]'
                  }`}
                >
                  <Bell className="h-[18px] w-[18px]" strokeWidth={2.05} />
                  <span className="absolute top-1.5 right-1.5 h-[9px] w-[9px] rounded-full bg-[#FF0F0F] ring-2 ring-white" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActivePopover((prev) => (prev === 'settings' ? null : 'settings'))
                  }
                  title="Configuración"
                  aria-label="Configuración"
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition ${
                    activePopover === 'settings'
                      ? 'bg-[#F1F4F9] text-[#111317]'
                      : 'text-[#687080] hover:bg-[#F3F5FA] hover:text-[#111317]'
                  }`}
                >
                  <Settings className="h-[18px] w-[18px]" strokeWidth={2.05} />
                </button>
                <button type="button" onClick={onLogout} title="Cerrar sesión" aria-label="Cerrar sesión"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#687080] transition hover:bg-red-50 hover:text-red-600">
                  <LogOut size={18} />
                </button>
              </div>

              {/* Popover desplegable de Notificaciones o Configuración */}
              <AnimatePresence>
                {activePopover && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                    className="absolute top-11 right-3 z-50 w-[245px] rounded-2xl border border-neutral-200 bg-white p-3.5 text-[11.5px] text-neutral-900 shadow-[0_14px_34px_rgba(15,23,42,0.14)]"
                    style={{
                      fontFamily: "'Outfit', 'Segoe UI', sans-serif",
                    }}
                  >
                    {activePopover === 'settings' ? (
                      <div className="space-y-2">
                        <p className="font-bold text-neutral-900">Sesión Activa</p>
                        <p className="text-neutral-500">
                          Usuario:{' '}
                          <span className="font-semibold text-neutral-900">
                            {user.displayName}
                          </span>
                        </p>
                        <p className="text-neutral-500">{COSTS_AREA}</p>
                        <button type="button" onClick={() => selectSection('formats')}
                          className="mt-1 w-full cursor-pointer rounded-full bg-[#17181c] py-1.5 text-[11px] font-semibold text-white hover:bg-neutral-800">
                          Ir a Formato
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
            <WindowControls tone="light" tall />
          </header>

          {/* Contenedor interior redondeado (borderRadius: 15px, margen perimetral igual a left:370/top:56) en BLANCO PURO */}
          <div className="flex min-h-0 flex-1 p-[9px] lg:p-[11px]">
            <main className="app-no-drag light-scroll flex h-full min-w-0 flex-1 flex-col overflow-y-auto rounded-[15px] border border-[#E0E5EF] bg-[#FFFFFF] px-5 py-4 shadow-[0_3px_16px_rgba(15,23,42,0.03)] lg:px-7 lg:py-5">
              {/* VISTA PRINCIPAL DE INICIO: DASHBOARD FINANCIERO EN BLANCO */}
              {activeNav === 'dashboard' && <HomeFinanceDashboard />}
              <QuotesView active={activeNav === 'quotes'} />

              {/* VISTAS SECUNDARIAS DEL MENÚ LATERAL */}
              {(activeNav === 'orders' || activeNav === 'projects') && (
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
                    <span className="font-bold text-neutral-900">{user.displayName}</span>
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

              {hasOpenedFormats && (
                <Suspense fallback={<p role="status">Cargando formato…</p>}>
                  <FormatsView active={activeNav === 'formats'} />
                </Suspense>
              )}
            </main>
          </div>
        </div>
      </motion.div>
    </div>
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
