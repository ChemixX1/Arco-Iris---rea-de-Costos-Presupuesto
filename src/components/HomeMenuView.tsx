import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calculator, ChevronLeft, ChevronRight } from 'lucide-react';
import { Icon } from '@iconify/react';
import homeIcon from '@iconify-icons/hugeicons/home-09';
import invoiceIcon from '@iconify-icons/hugeicons/invoice-03';
import clipboardIcon from '@iconify-icons/hugeicons/clipboard-check';
import folderIcon from '@iconify-icons/hugeicons/folder-kanban';
import fileEditIcon from '@iconify-icons/hugeicons/file-edit';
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
import './homeTheme.css';
import './sectionsDark.css';
import { ProfileMenu } from './ProfileMenu';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { WindowControls } from './WindowControls';
import { HomeFinanceDashboard } from './HomeFinanceDashboard';
import { QuotesView } from './quotes/QuotesView';
import type { AuthenticatedUser } from './LoginView';
import type { SidebarSectionId } from '../data/mockMenuData';

const FormatsView = lazy(() => import('./formats/FormatsView').then(m => ({ default: m.FormatsView })));

interface HomeMenuViewProps {
  user: AuthenticatedUser;
  onLogout: () => void;
}

const THEME_KEY = 'arco-iris.theme';

function initialDarkMode() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}
const EMPTY_AREA_SLOTS = 4;

const NAV_MODULES = [
  { id: 'dashboard', label: 'Inicio', icon: homeIcon },
  { id: 'quotes', label: 'Cotizaciones', icon: invoiceIcon },
  { id: 'orders', label: 'Órdenes', icon: clipboardIcon },
  { id: 'projects', label: 'Proyectos', icon: folderIcon },
  { id: 'formats', label: 'Formato', icon: fileEditIcon },
] as const;

export function HomeMenuView({ user, onLogout }: HomeMenuViewProps) {
  const [activeNav, setActiveNav] = useState<SidebarSectionId>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const toggleLabel = isSidebarCollapsed ? 'Mostrar panel de opciones' : 'Ocultar panel de opciones';
  const [dark, setDark] = useState(initialDarkMode);
  const theme = dark ? 'dark' : 'light';

  useLayoutEffect(() => {
    // Some dialogs are mounted outside the workspace.
    document.documentElement.dataset.theme = theme;
    window.electronAPI?.setTitleBar(dark
      ? { color: '#141414', symbolColor: '#F7F7F7' }
      : { color: '#FFFFFF', symbolColor: '#111111' });
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // The switch still works for this session if storage is unavailable.
    }
    return () => { delete document.documentElement.dataset.theme; };
  }, [dark, theme]);

  const [selection, setSelection] = useState(0);
  const [hasOpenedFormats, setHasOpenedFormats] = useState(false);
  const selectSection = (id: SidebarSectionId) => {
    if (id === 'formats') setHasOpenedFormats(true);
    setActiveNav(id);
    setSelection(value => value + 1);
  };

  return (
    <div
      data-theme={theme}
      className="home-shell relative flex h-screen w-screen overflow-hidden select-none"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
      }}
    >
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
                    title={user.area}
                    aria-label={user.area}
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
                <h2 className="sidebar-heading" id="area-title">{user.area}</h2>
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
                          className="absolute inset-0 -z-10 rounded-[8px] bg-[#005bff]"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        />
                      )}
                      <span className="flex w-[25px] shrink-0 justify-center">
                        <Icon icon={mod.icon} width={23} aria-hidden="true" />
                      </span>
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
              />
            </div>
          </div>

        </aside>

        {/* ==================== ÁREA DERECHA: BARRA SUPERIOR DE 46px + CONTENEDOR PRINCIPAL REDONDEADO (15px) ==================== */}
        <div className="home-workspace flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Barra superior (height: 46px, siguiendo left: 359, height: 47 del diseño) */}
          <header
            className="relative z-30 flex h-[46px] w-full shrink-0 items-center border-b"
            style={{
              fontFamily: "'Montserrat', 'Outfit', sans-serif",
            }}
          >
            <div className="app-drag-region h-full flex-1" />
            <ProfileMenu user={user} dark={dark} onToggleTheme={() => setDark(value => !value)} onLogout={onLogout} />
            <WindowControls tone={dark ? 'login' : 'light'} tall />
          </header>

          <div className="flex min-h-0 flex-1 p-[9px] lg:p-[11px]">
            <main data-section={activeNav} className="app-no-drag light-scroll flex h-full min-w-0 flex-1 flex-col overflow-y-auto rounded-[15px] border border-[#E0E5EF] bg-[#FFFFFF] px-5 py-4 shadow-[0_3px_16px_rgba(15,23,42,0.03)] lg:px-7 lg:py-5">
              {activeNav === 'dashboard' && <HomeFinanceDashboard firstName={user.displayName.trim().split(/\s+/)[0]} />}
              <QuotesView active={activeNav === 'quotes'} />

              {hasOpenedFormats && (
                <Suspense fallback={activeNav === 'formats' && <p role="status">Cargando formato…</p>}>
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
