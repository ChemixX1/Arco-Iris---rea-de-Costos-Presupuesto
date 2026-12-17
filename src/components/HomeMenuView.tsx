import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  Search,
  Settings,
  ShoppingCart,
  SquarePen,
  Star,
} from 'lucide-react';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { WindowControls } from './WindowControls';
import { DashboardIllustration } from './DashboardIllustrations';
import type { AuthenticatedUser } from './LoginView';
import {
  FICTITIOUS_FINANCE_KPIS,
  FICTITIOUS_PROJECTS,
  INITIAL_ORDER_REPORTS,
  INITIAL_SUMMARY_CART,
  MOCK_CATEGORIES,
  MOCK_FEATURED_ITEMS,
  type FeaturedCostItem,
  type OrderReportRow,
  type SidebarSectionId,
  type SummaryCartItem,
} from '../data/mockMenuData';

interface HomeMenuViewProps {
  user: AuthenticatedUser;
  onLogout: () => void;
}

type OrderMode = 'Directo' | 'En Obra' | 'Almacén';

const PROMO_CODES = ['CC-2026', 'OBRA-N4', 'ARCO-10'] as const;

export function HomeMenuView({ user, onLogout }: HomeMenuViewProps) {
  const [activeNav, setActiveNav] = useState<SidebarSectionId>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showAllDishes, setShowAllDishes] = useState(false);
  const [showAllReports, setShowAllReports] = useState(false);
  const [showCategoryNames, setShowCategoryNames] = useState(false);

  const [orderMode, setOrderMode] = useState<OrderMode>('Directo');
  const [cartItems, setCartItems] = useState<SummaryCartItem[]>(INITIAL_SUMMARY_CART);
  const [promoIndex, setPromoIndex] = useState(0);
  const [orderCounter, setOrderCounter] = useState(1099);
  const [reports, setReports] = useState<OrderReportRow[]>(INITIAL_ORDER_REPORTS);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activePopover, setActivePopover] = useState<'settings' | 'notifications' | null>(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 2600);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOCK_FEATURED_ITEMS.filter((item) => {
      const matchesCat = !selectedCategory || item.categoryId === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.spec.toLowerCase().includes(q) ||
        item.categoryId.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [searchQuery, selectedCategory]);

  const visibleItems = showAllDishes ? filteredItems : filteredItems.slice(0, 4);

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

  const visibleReports = showAllReports ? filteredReports : filteredReports.slice(0, 2);

  const subTotal = useMemo(
    () => cartItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [cartItems]
  );

  const deliveryCharge = useMemo(() => {
    if (cartItems.length === 0) return 0;
    if (orderMode === 'Directo') return 10;
    if (orderMode === 'En Obra') return 15;
    return 0;
  }, [cartItems.length, orderMode]);

  const totalAmount = subTotal + deliveryCharge;

  const handleAddFeaturedToCart = (item: FeaturedCostItem) => {
    setCartItems((prev) => {
      const existing = prev.find((c) => c.itemId === item.id);
      if (existing) {
        return prev.map((c) =>
          c.itemId === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          id: `cart-${Date.now()}`,
          itemId: item.id,
          name: item.name,
          spec: item.spec,
          unitPrice: item.unitPrice,
          quantity: 1,
          icon: item.icon,
        },
      ];
    });
    triggerToast(`"${item.name}" agregado a la solicitud #${orderCounter}`);
  };

  const handleUpdateQty = (cartId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.id === cartId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleEditCartItem = (item: SummaryCartItem) => {
    const altSpecs = ['Prioridad Alta · Obra', 'Turno Diurno · Sede', 'Frente Principal'];
    const nextSpec = altSpecs[(item.quantity + item.name.length) % altSpecs.length];
    setCartItems((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, spec: nextSpec } : c))
    );
    triggerToast(`Detalle actualizado: ${item.name} (${nextSpec})`);
  };

  const handleToggleReportStatus = (reportId: string) => {
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? { ...r, status: r.status === 'Completed' ? 'Pending' : 'Completed' }
          : r
      )
    );
  };

  const handleConfirmOrder = () => {
    if (cartItems.length === 0) {
      triggerToast('Agregue al menos una partida ficticia para confirmar.');
      return;
    }

    const newOrderRow: OrderReportRow = {
      id: `rep-${Date.now()}`,
      customer: `Usuario ${user.username}`,
      avatarBg: '#EB5342',
      avatarAccent: '#FFFFFF',
      initials: 'DJ',
      orderNumber: `0198842100${orderCounter}`,
      address: `Modalidad ${orderMode} · Sede Central`,
      amount: Number(totalAmount.toFixed(2)),
      status: 'Completed',
    };

    setReports((prev) => [newOrderRow, ...prev]);
    triggerToast(`Orden #${orderCounter} registrada por $${totalAmount.toFixed(2)}`);
    setOrderCounter((n) => n + 1);
  };

  return (
    <div
      className="relative flex h-screen w-screen overflow-hidden bg-[#1B1B1E] select-none"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      {/* Controles nativos de ventana sin marco (Minimizar, Maximizar, Cerrar) */}
      <WindowControls tone="login" />

      {/* Notificación flotante interactiva */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-[#25262B]/95 px-4 py-2 text-[12px] font-medium text-white shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-md"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#38B653]" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contenedor principal sin marcos ocupando el 100% del ancho y alto del programa */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex h-full w-full overflow-hidden bg-[#1B1B1E]"
      >
        {/* ==================== COLUMNA 1: SIDEBAR CON RIEL ORGÁNICO CURVO ==================== */}
        <aside className="app-no-drag relative flex w-[212px] shrink-0 flex-col justify-between border-r border-white/[0.03] bg-[#252528] py-6 lg:w-[234px]">
          {/* Logo corporativo superior un poco más grande */}
          <div className="flex flex-col items-center px-3 pt-1.5">
            <ArcoIrisLogo
              variant="onDark"
              className="h-auto w-[164px] drop-shadow-md lg:w-[182px]"
            />
          </div>

          {/* Bloque central de navegación con el riel gris curvo lateral izquierdo */}
          <div className="relative my-auto py-9">
            {/* Silueta curva orgánica izquierda (#4E4F53) exacta al diseño de referencia */}
            <svg
              viewBox="0 0 64 420"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-y-0 left-0 h-full w-[62px]"
            >
              <path
                d="M 0,0 C 0,24 62,22 62,54 L 62,366 C 62,398 0,396 0,420 Z"
                fill="#4D4E52"
              />
            </svg>

            <nav className="relative z-10 flex flex-col gap-7">
              {/* Opción 1: Inicio / Dashboard */}
              <SidebarNavRow
                active={activeNav === 'dashboard'}
                label="Inicio"
                onClick={() => setActiveNav('dashboard')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor">
                    <rect x="3" y="3" width="8" height="9.5" rx="2.2" />
                    <rect x="13" y="3" width="8" height="6" rx="2.2" />
                    <rect x="3" y="14.5" width="8" height="6.5" rx="2.2" />
                    <rect x="13" y="11" width="8" height="10" rx="2.2" />
                  </svg>
                }
              />

              {/* Opción 2: Órdenes */}
              <SidebarNavRow
                active={activeNav === 'orders'}
                label="Órdenes"
                onClick={() => setActiveNav('orders')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="currentColor" />
                    <rect x="7" y="7.5" width="10" height="2" rx="1" fill="#4D4E52" />
                    <rect x="7" y="11.5" width="6.5" height="1.8" rx="0.9" fill="#4D4E52" />
                    <rect x="7" y="15" width="8.5" height="1.8" rx="0.9" fill="#4D4E52" />
                  </svg>
                }
              />

              {/* Opción 3: Proyectos / Sedes */}
              <SidebarNavRow
                active={activeNav === 'projects'}
                label="Proyectos"
                onClick={() => setActiveNav('projects')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none">
                    <path
                      d="M12 3.2C8.96 3.2 6.5 5.62 6.5 8.6C6.5 12.45 12 17.6 12 17.6C12 17.6 17.5 12.45 17.5 8.6C17.5 5.62 15.04 3.2 12 3.2Z"
                      fill="currentColor"
                    />
                    <circle cx="12" cy="8.5" r="2.2" fill="#4D4E52" />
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
                label="Finanzas"
                onClick={() => setActiveNav('finance')}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none">
                    <rect x="3" y="5" width="18" height="4.2" rx="2" fill="currentColor" />
                    <rect x="5.5" y="7.5" width="13" height="12.5" rx="2.4" fill="currentColor" />
                    <rect x="8.2" y="11" width="4.5" height="3" rx="0.8" fill="#4D4E52" />
                    <circle cx="15.3" cy="16" r="1.2" fill="#4D4E52" />
                  </svg>
                }
              />

              {/* Opción 5: Salir / Cerrar sesión */}
              <SidebarNavRow
                active={false}
                label="Salir"
                onClick={onLogout}
                icon={
                  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none">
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

          {/* Botones circulares inferiores (Configuración y Notificaciones) */}
          <div className="relative flex items-center gap-3.5 pl-6">
            <button
              type="button"
              onClick={() =>
                setActivePopover((prev) => (prev === 'settings' ? null : 'settings'))
              }
              aria-label="Configuración"
              className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-[#3D2B2A] text-white/90 transition hover:scale-105 hover:bg-[#4F3634] hover:text-white"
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
              aria-label="Notificaciones"
              className="relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-[#3D2B2A] text-white/90 transition hover:scale-105 hover:bg-[#4F3634] hover:text-white"
            >
              <Bell className="h-[17px] w-[17px]" />
              <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#EB5342]" />
            </button>

            {/* Popover ficticio para Configuración o Notificaciones */}
            <AnimatePresence>
              {activePopover && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="absolute bottom-12 left-5 z-40 w-[225px] rounded-2xl border border-white/10 bg-[#2C2D32] p-3.5 text-[11.5px] text-white shadow-2xl"
                >
                  {activePopover === 'settings' ? (
                    <div className="space-y-2">
                      <p className="font-bold text-white">Sesión Activa</p>
                      <p className="text-[#A9ABB2]">
                        Usuario: <span className="font-semibold text-white">{user.username}</span>
                      </p>
                      <p className="text-[#A9ABB2]">Área: Costos &amp; Presupuesto</p>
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
                      <p className="font-bold text-white">Alertas Recientes (2)</p>
                      <div className="rounded-xl bg-white/[0.05] p-2 text-[11px] text-[#D1D3DA]">
                        • Partida Concreto f’c 280 actualizada hace 12 min.
                      </div>
                      <div className="rounded-xl bg-white/[0.05] p-2 text-[11px] text-[#D1D3DA]">
                        • Orden #1098 aprobada en Planta Norte.
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </aside>

        {/* ==================== COLUMNA 2: ÁREA CENTRAL DINÁMICA ==================== */}
        <main className="dark-scroll flex min-w-0 flex-1 flex-col justify-between overflow-y-auto bg-[#1B1B1E] px-6 py-6 lg:px-9">
          {/* Barra superior de búsqueda + credencial activa */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex h-[44px] w-full max-w-[495px] items-center rounded-full border border-white/[0.13] bg-[#212124] pl-5 pr-1.5 transition focus-within:border-[#EB5342]/65">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar partida, proyecto, categoría u orden..."
                className="w-full bg-transparent text-[12.5px] text-white placeholder-[#6D6E74] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (searchQuery) {
                    triggerToast(`Filtrando resultados para "${searchQuery}"`);
                  }
                }}
                aria-label="Buscar"
                className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#525358] text-white transition hover:bg-[#63646A]"
              >
                <Search className="h-[15px] w-[15px]" strokeWidth={2.2} />
              </button>
            </div>

            {/* Píldora discreta del usuario autenticado */}
            <div className="hidden items-center gap-2 rounded-full border border-white/[0.07] bg-[#242529] px-3.5 py-1.5 text-[11.5px] xl:flex">
              <span className="h-2 w-2 rounded-full bg-[#38B653]" />
              <span className="text-[#9E9FA6]">Usuario:</span>
              <span className="font-bold text-white">{user.username}</span>
            </div>
          </div>

          {activeNav === 'dashboard' && (
            <div className="mt-5 flex flex-1 flex-col justify-between gap-5">
              {/* ---------- SECCIÓN 1: CATEGORÍAS CIRCULARES ---------- */}
              <section>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-bold tracking-tight text-white">
                      Categorías
                    </h2>
                    <p className="text-[11.5px] text-[#A2A3AA]">
                      <span className="font-semibold text-[#EB5342]">10+ Nuevas</span>{' '}
                      categorías agregadas esta semana
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCategory) {
                        setSelectedCategory(null);
                      } else {
                        setShowCategoryNames((v) => !v);
                      }
                    }}
                    className="group flex cursor-pointer items-center gap-2.5 text-[11.5px] font-medium text-[#D6D7DC] hover:text-white"
                  >
                    <span>{selectedCategory ? 'Ver todas' : 'Ver más'}</span>
                    <span className="flex h-[26px] w-[19px] items-center justify-center rounded-full bg-[#57585E] text-white transition group-hover:bg-[#EB5342]">
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </span>
                  </button>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2.5 overflow-x-auto pb-1">
                  {MOCK_CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSelectedCategory((prev) => (prev === cat.id ? null : cat.id))
                        }
                        title={`${cat.name} (${cat.countLabel})`}
                        className="group flex shrink-0 cursor-pointer flex-col items-center gap-1.5 focus:outline-none"
                      >
                        <div
                          className={`flex h-[56px] w-[56px] items-center justify-center rounded-full border transition-all duration-200 group-hover:-translate-y-0.5 lg:h-[60px] lg:w-[60px] ${
                            isSelected
                              ? 'scale-105 border-[#EB5342] ring-2 ring-[#EB5342]/40'
                              : 'border-white/[0.08] group-hover:border-white/25'
                          }`}
                          style={{
                            background:
                              'radial-gradient(circle at 35% 28%, #5B544F 0%, #3A383A 64%, #29292C 100%)',
                            boxShadow: '0 8px 18px rgba(0, 0, 0, 0.34)',
                          }}
                        >
                          <DashboardIllustration
                            kind={cat.icon}
                            className="h-9 w-9 drop-shadow-[0_4px_5px_rgba(0,0,0,0.48)] transition-transform duration-200 group-hover:scale-110 lg:h-10 lg:w-10"
                          />
                        </div>
                        {(showCategoryNames || isSelected) && (
                          <span
                            className={`text-[10.5px] font-medium ${
                              isSelected ? 'text-[#EB5342]' : 'text-[#A9ABB2]'
                            }`}
                          >
                            {cat.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ---------- SECCIÓN 2: PARTIDAS POPULARES (TARJETAS CON ÍCONO 3D FLOTANTE) ---------- */}
              <section>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-bold tracking-tight text-white">
                      Partidas Frecuentes
                    </h2>
                    <p className="text-[11.5px] text-[#A2A3AA]">
                      <span className="font-semibold text-[#EB5342]">20+ Nuevas</span>{' '}
                      partidas ficticias habilitadas esta semana
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllDishes((v) => !v)}
                    className="group flex cursor-pointer items-center gap-2.5 text-[11.5px] font-medium text-[#D6D7DC] hover:text-white"
                  >
                    <span>{showAllDishes ? 'Compactar' : 'Ver más'}</span>
                    <span className="flex h-[26px] w-[19px] items-center justify-center rounded-full bg-[#57585E] text-white transition group-hover:bg-[#EB5342]">
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </span>
                  </button>
                </div>

                <div className="mt-9 grid grid-cols-3 gap-x-3.5 gap-y-10 xl:grid-cols-4">
                  {visibleItems.map((item, idx) => (
                    <motion.div
                      key={item.id}
                      layout
                      whileHover={{ y: -4 }}
                      onClick={() => handleAddFeaturedToCart(item)}
                      className={`group relative cursor-pointer flex-col items-center rounded-[20px] border border-white/[0.04] bg-[#25262A] px-3.5 pt-11 pb-3.5 text-center transition-colors hover:border-white/[0.12] hover:bg-[#2B2C31] ${
                        !showAllDishes && idx === 3 ? 'hidden xl:flex' : 'flex'
                      }`}
                      style={{
                        boxShadow: '0 12px 26px rgba(0, 0, 0, 0.28)',
                      }}
                    >
                      {/* Ilustración 3D sobresaliendo del borde superior de la tarjeta */}
                      <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 transition-transform duration-300 group-hover:scale-108">
                        <DashboardIllustration
                          kind={item.icon}
                          className="h-[68px] w-[68px] drop-shadow-[0_10px_10px_rgba(0,0,0,0.55)]"
                        />
                      </div>

                      <h3 className="mt-0.5 line-clamp-1 text-[14.5px] font-bold text-white">
                        {item.name}
                      </h3>
                      <span className="mt-0.5 text-[10.5px] text-[#7D7E85]">
                        Costo Base
                      </span>
                      <span className="mt-0.5 text-[14px] font-extrabold text-white">
                        $ {item.unitPrice.toFixed(2)}
                      </span>

                      <div className="mt-3 flex w-full items-end justify-between">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-white">
                          <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
                          <span>{item.rating.toFixed(1)}</span>
                        </div>
                        <div className="text-right leading-tight">
                          <div className="text-[9.5px] text-[#94969D]">{item.totalCount}</div>
                          <div className="text-[10px] font-bold text-white">Total Uso</div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>

              {/* ---------- SECCIÓN 3: REPORTE DE ÓRDENES ---------- */}
              <section>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-bold tracking-tight text-white">
                      Reporte de Órdenes
                    </h2>
                    <p className="text-[11.5px] text-[#A2A3AA]">
                      <span className="font-semibold text-[#EB5342]">¡Wow! 100+ Nuevas</span>{' '}
                      órdenes registradas esta semana
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllReports((v) => !v)}
                    className="group flex cursor-pointer items-center gap-2.5 text-[11.5px] font-medium text-[#D6D7DC] hover:text-white"
                  >
                    <span>{showAllReports ? 'Ver menos' : 'Ver más'}</span>
                    <span className="flex h-[26px] w-[19px] items-center justify-center rounded-full bg-[#57585E] text-white transition group-hover:bg-[#EB5342]">
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </span>
                  </button>
                </div>

                {/* Encabezado tipo cápsula redondeada */}
                <div className="mt-3 grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 rounded-full bg-[#2E2F34] px-5 py-2.5 text-[11.5px] font-medium text-[#B8BAC1]">
                  <span>Responsable</span>
                  <span>N° de Orden</span>
                  <span>Ubicación</span>
                  <span className="text-right">Monto</span>
                  <span className="text-right">Estado</span>
                </div>

                {/* Filas del reporte */}
                <div className="mt-1.5 divide-y divide-white/[0.05]">
                  {visibleReports.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 px-5 py-2.5 text-[11.5px] transition hover:bg-white/[0.02]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ReportAvatar
                          bg={row.avatarBg}
                          accent={row.avatarAccent}
                          initials={row.initials}
                        />
                        <span className="truncate font-medium text-white">
                          {row.customer}
                        </span>
                      </div>

                      <span className="truncate text-[#9E9FA7]">{row.orderNumber}</span>
                      <span className="truncate text-[#9E9FA7]">{row.address}</span>
                      <span className="text-right font-medium text-[#D5D6DC]">
                        ${row.amount.toFixed(2)}
                      </span>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleToggleReportStatus(row.id)}
                          title="Clic para alternar estado ficticio"
                          className={`min-w-[84px] cursor-pointer rounded-full px-3 py-1 text-center text-[10.5px] font-semibold text-white shadow-sm transition hover:brightness-110 ${
                            row.status === 'Completed'
                              ? 'bg-[#38B653]'
                              : 'bg-[#DF9E42]'
                          }`}
                        >
                          {row.status === 'Completed' ? 'Completado' : 'Pendiente'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* VISTAS FICTICIAS ADICIONALES DEL MENÚ LATERAL (Órdenes, Proyectos, Finanzas) */}
          {activeNav === 'orders' && (
            <div className="mt-6 flex-1 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[20px] font-bold text-white">
                     Bandeja Ficticia de Órdenes &amp; Requerimientos
                  </h2>
                  <p className="text-[12px] text-[#9E9FA7]">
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

              <div className="grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 rounded-full bg-[#2E2F34] px-5 py-2.5 text-[11.5px] font-medium text-[#B8BAC1]">
                <span>Responsable</span>
                <span>N° de Orden</span>
                <span>Ubicación</span>
                <span className="text-right">Monto</span>
                <span className="text-right">Estado</span>
              </div>

              <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.05] bg-[#232428] px-2">
                {filteredReports.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[1.35fr_1.15fr_1.25fr_0.75fr_0.9fr] items-center gap-2 px-4 py-3 text-[12px]"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
                        style={{ backgroundColor: row.avatarBg, color: row.avatarAccent }}
                      >
                        {row.initials}
                      </div>
                      <span className="font-medium text-white">{row.customer}</span>
                    </div>
                    <span className="text-[#9E9FA7]">{row.orderNumber}</span>
                    <span className="text-[#9E9FA7]">{row.address}</span>
                    <span className="text-right font-semibold text-white">
                      ${row.amount.toFixed(2)}
                    </span>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleToggleReportStatus(row.id)}
                        className={`min-w-[86px] cursor-pointer rounded-full px-3 py-1 text-[10.5px] font-semibold text-white ${
                          row.status === 'Completed' ? 'bg-[#38B653]' : 'bg-[#DF9E42]'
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
            <div className="mt-6 flex-1 space-y-4">
              <div>
                <h2 className="text-[20px] font-bold text-white">
                  Proyectos &amp; Frentes Activos (Datos Ficticios)
                </h2>
                <p className="text-[12px] text-[#9E9FA7]">
                  Centros de costo simulados para Arco Iris Maquiservicios.
                </p>
              </div>

              <div className="grid gap-4">
                {FICTITIOUS_PROJECTS.map((proj) => {
                  const pct = Math.round((proj.executed / proj.budget) * 100);
                  return (
                    <div
                      key={proj.id}
                      className="rounded-[20px] border border-white/[0.06] bg-[#25262A] p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="rounded-full bg-[#EB5342]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#EB5342]">
                            {proj.code}
                          </span>
                          <h3 className="mt-1.5 text-[15.5px] font-bold text-white">
                            {proj.name}
                          </h3>
                          <p className="text-[11.5px] text-[#9A9BA2]">
                            {proj.location} · Resp: {proj.manager}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#38B653]/20 px-3 py-1 text-[11px] font-semibold text-[#4ADE80]">
                          {proj.status}
                        </span>
                      </div>

                      <div className="mt-4">
                        <div className="mb-1.5 flex justify-between text-[11.5px]">
                          <span className="text-[#A8A9B0]">
                            Ejecutado: <strong className="text-white">${proj.executed.toLocaleString()}</strong> / ${proj.budget.toLocaleString()}
                          </span>
                          <span className="font-bold text-[#EB5342]">{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#18181B]">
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
            <div className="mt-6 flex-1 space-y-5">
              <div>
                <h2 className="text-[20px] font-bold text-white">
                  Resumen Financiero &amp; Control Presupuestal (Ficticio)
                </h2>
                <p className="text-[12px] text-[#9E9FA7]">
                  Indicadores preliminares de muestra para el Área de Costos &amp; Presupuesto.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4">
                {FICTITIOUS_FINANCE_KPIS.map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-[20px] border border-white/[0.06] bg-[#25262A] p-4"
                  >
                    <p className="text-[11.5px] text-[#9E9FA7]">{kpi.label}</p>
                    <p className="mt-2 text-[20px] font-extrabold text-white">{kpi.amount}</p>
                    <span
                      className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                        kpi.positive
                          ? 'bg-[#38B653]/20 text-[#4ADE80]'
                          : 'bg-[#DF9E42]/20 text-[#FBBF24]'
                      }`}
                    >
                      {kpi.trend}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-[22px] border border-white/[0.06] bg-[#25262A] p-5">
                <h3 className="text-[14.5px] font-bold text-white">
                  Distribución Ficticia por Rubro
                </h3>
                <div className="mt-4 space-y-3.5 text-[12px]">
                  {[
                    { name: 'Horas Máquina & Equipos Pesados', pct: 46, color: '#EB5342' },
                    { name: 'Concreto, Agregados & Acero', pct: 32, color: '#F59E0B' },
                    { name: 'Combustible & Logística de Obra', pct: 22, color: '#38B653' },
                  ].map((bar) => (
                    <div key={bar.name}>
                      <div className="mb-1 flex justify-between">
                        <span className="text-[#D0D1D7]">{bar.name}</span>
                        <span className="font-bold text-white">{bar.pct}%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#18181B]">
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

        {/* ==================== COLUMNA 3: PANEL DERECHO TIPO TICKET PERFORADO ==================== */}
        <section className="flex w-[300px] shrink-0 flex-col py-6 pr-6 pl-1 lg:w-[330px]">
          <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[26px] bg-[#36373B] shadow-[0_16px_36px_rgba(0,0,0,0.42)]">
            {/* PARTE SUPERIOR DEL TICKET */}
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Tarjeta interna de dirección / sede */}
              <div className="mx-4 mt-4 rounded-[18px] bg-[#4C4D52] p-4">
                <h3 className="text-[13.5px] font-bold uppercase tracking-[0.04em] text-white">
                  SEDE DE ENTREGA
                </h3>
                <div className="mt-2.5 flex items-center gap-2 text-[11.5px] text-[#E4E5EA]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-white" />
                  <span className="truncate">Av. Industrial 1478, Sede Central</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#D2D4DA]">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-white" />
                  <span>20 min · Turno Activo</span>
                </div>
              </div>

              {/* Encabezado Carrito / Solicitud */}
              <div className="mx-5 mt-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-white" />
                  <span className="text-[14.5px] font-semibold text-white">Solicitud</span>
                </div>
                <span className="text-[11px] text-[#A2A3AA]">
                  Orden ID: #{orderCounter}
                </span>
              </div>

              {/* Selector segmentado de 3 opciones con cápsula roja activa */}
              <div className="mx-4 mt-3 grid grid-cols-3 items-center rounded-full border border-white/25 bg-[#2E2F33] p-1 text-[11px]">
                {(['Directo', 'En Obra', 'Almacén'] as const).map((mode, idx, arr) => {
                  const isActive = orderMode === mode;
                  const nextIsActive = idx < arr.length - 1 && orderMode === arr[idx + 1];
                  const showDivider = idx < arr.length - 1 && !isActive && !nextIsActive;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setOrderMode(mode)}
                      className={`relative cursor-pointer rounded-full py-1.5 text-center font-medium transition-colors ${
                        isActive ? 'font-semibold text-white' : 'text-[#B9BBC2] hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="order-mode-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-gradient-to-r from-[#DF3C32] to-[#EE5847] shadow-[0_3px_10px_rgba(235,83,66,0.45)]"
                        />
                      )}
                      <span className="relative z-10">{mode}</span>
                      {showDivider && (
                        <span className="pointer-events-none absolute top-1/2 right-0 h-3.5 w-[1px] -translate-y-1/2 bg-white/15" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Lista de ítems seleccionados */}
              <div className="dark-scroll mx-5 mt-2.5 min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto pr-0.5">
                {cartItems.length === 0 ? (
                  <div className="flex h-full items-center justify-center py-8 text-center text-[11.5px] text-[#9E9FA7]">
                    Seleccione cualquier partida del panel central para agregarla.
                  </div>
                ) : (
                  cartItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 py-3"
                    >
                      <DashboardIllustration
                        kind={item.icon}
                        className="h-11 w-11 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.42)]"
                      />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-bold text-white">
                          {item.name}
                        </p>
                        <p className="truncate text-[10.5px] text-[#9D9EA5]">
                          {item.spec}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.id, -1)}
                            aria-label="Disminuir cantidad"
                            className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-white/45 text-white transition hover:border-white hover:bg-white/10"
                          >
                            <Minus className="h-2.5 w-2.5" />
                          </button>
                          <span className="min-w-[12px] text-center text-[11.5px] font-semibold text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.id, 1)}
                            aria-label="Aumentar cantidad"
                            className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-white/45 text-white transition hover:border-white hover:bg-white/10"
                          >
                            <Plus className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleEditCartItem(item)}
                        aria-label="Editar detalle"
                        className="flex h-[27px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#232428] shadow-sm transition hover:bg-neutral-200"
                      >
                        <SquarePen className="h-3.5 w-3.5" strokeWidth={2.1} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* LÍNEA DE CORTE / PERFORACIÓN DE TICKET CON MUESCAS SEMICIRCULARES */}
            <div className="relative my-1.5 flex items-center">
              <span className="-ml-3 h-6 w-6 shrink-0 rounded-full bg-[#1B1B1E]" />
              <div className="mx-1 flex-1 border-t-2 border-dashed border-[#1B1B1E]" />
              <span className="-mr-3 h-6 w-6 shrink-0 rounded-full bg-[#1B1B1E]" />
            </div>

            {/* PARTE INFERIOR DEL TICKET (Código, Subtotal, Total, Confirmar) */}
            <div className="px-5 pt-1 pb-5">
              <div className="flex items-center justify-between rounded-full bg-[#404146] py-1.5 pr-1.5 pl-4">
                <span className="text-[11px] font-medium text-[#D5D6DC]">
                  Código Centro
                </span>
                <button
                  type="button"
                  onClick={() => setPromoIndex((i) => (i + 1) % PROMO_CODES.length)}
                  title="Clic para cambiar centro de costo ficticio"
                  className="cursor-pointer rounded-full bg-[#151517] px-5 py-1.5 text-[10.5px] font-bold tracking-wider text-white transition hover:bg-black"
                >
                  {PROMO_CODES[promoIndex]}
                </button>
              </div>

              <div className="mt-3.5 space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#C8C9D0]">Sub Total</span>
                  <span className="font-semibold text-white">
                    ${subTotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#C8C9D0]">Cargo Operativo</span>
                  <span className="font-semibold text-white">${deliveryCharge}</span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2.5">
                  <span className="text-[13.5px] font-extrabold tracking-wide text-white uppercase">
                    TOTAL
                  </span>
                  <span className="text-[16.5px] font-extrabold text-white">
                    ${totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirmOrder}
                className="mt-4 w-full cursor-pointer rounded-full bg-[#151517] py-3.5 text-[13px] font-semibold text-white shadow-[0_8px_20px_rgba(0,0,0,0.45)] transition hover:bg-[#0D0D0F] active:scale-[0.985]"
              >
                Confirmar Orden
              </button>
            </div>
          </div>
        </section>
      </motion.div>
    </div>
  );
}

interface SidebarNavRowProps {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

function SidebarNavRow({ active, label, icon, onClick }: SidebarNavRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full cursor-pointer items-center py-0.5 text-left focus:outline-none"
    >
      {/* Ícono centrado exactamente dentro del riel gris de 62px */}
      <div
        className={`flex w-[62px] shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-108 ${
          active ? 'text-[#EB5342]' : 'text-white/95 group-hover:text-white'
        }`}
      >
        {icon}
      </div>

      {/* Punto indicador coral incrustado justo sobre el borde del riel gris */}
      {active && (
        <motion.span
          layoutId="sidebar-rail-dot"
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className="absolute left-[62px] flex h-[13px] w-[13px] -translate-x-1/2 items-center justify-center rounded-full bg-[#252528]"
        >
          <span className="h-[6px] w-[6px] rounded-full bg-[#EB5342] shadow-[0_0_8px_#EB5342]" />
        </motion.span>
      )}

      {/* Etiqueta a la derecha del riel */}
      <span
        className={`pl-5 text-[12.5px] transition-colors ${
          active
            ? 'font-semibold text-[#EB5342]'
            : 'font-medium text-[#86878D] group-hover:text-white/90'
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
      className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 shadow-sm"
      style={{ backgroundColor: bg }}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
        {/* Busto ilustrado */}
        <path
          d="M7 30C7.8 24.4 11.4 21.5 16 21.5C20.6 21.5 24.2 24.4 25 30H7Z"
          fill={accent}
        />
        {/* Rostro cálido */}
        <circle cx="16" cy="13.2" r="5.3" fill="#FDE2C4" />
        {/* Cabello estilizado */}
        <path
          d="M10.7 12.6C10.7 9.4 13.1 7.3 16.2 7.3C19.2 7.3 21.3 9.3 21.3 12.2C19.8 10.9 18 10.5 15.8 10.7C13.6 10.9 12 11.6 10.7 12.6Z"
          fill="#1F2937"
        />
      </svg>
    </div>
  );
}
