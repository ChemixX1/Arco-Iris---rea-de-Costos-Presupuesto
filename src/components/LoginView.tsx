import { memo, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Eye, EyeOff } from 'lucide-react';
import { Icon } from '@iconify/react';
import userIcon from '@iconify-icons/hugeicons/user-03';
import lockIcon from '@iconify-icons/hugeicons/square-lock-02';
import '@fontsource/anta/400.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/700-italic.css';
import '../assets/fonts/dela-gothic-one/dela-gothic-one.css';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { WindowControls } from './WindowControls';
import { playIntroSound } from '../utils/introAudio';
import loginBg from '../assets/login-costa-bg.webp';

const BACKGROUND_STYLE = {
  backgroundImage: `url(${loginBg})`,
  backgroundSize: 'cover',
  backgroundPosition: 'left center',
  backgroundAttachment: 'fixed',
} as const;

const EASE_SILK: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CONFETTI_COLORS = ['#004BB1', '#FFB000', '#EB4165', '#35A662'];

function RememberConfetti() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i * Math.PI) / 8;
        const radius = i % 2 ? 32 : 46;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius - 10;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 -ml-[2px] -mt-[3px] h-[6px] w-[4px] rounded-[1px]"
            style={{ backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }}
            initial={{ opacity: 0 }}
            animate={{
              x: [0, x * 0.8, x],
              y: [0, y * 0.8, y + 18],
              rotate: [0, i % 2 ? 160 : -160, i % 2 ? 300 : -300],
              opacity: [1, 1, 0],
            }}
            transition={{ duration: 0.56, times: [0, 0.45, 1], ease: 'easeOut' }}
          />
        );
      })}
    </span>
  );
}

const STORAGE_KEY = 'arco_iris_remembered_credentials_v1';
const LoginLogo = memo(ArcoIrisLogo);
const NAME_TRANSITION = { duration: 0.26, ease: 'easeOut' } as const;

const VALID_USER = '77101000';
const VALID_PASS = 'Djose.2021!!';

const USER_DISPLAY_NAMES: Record<string, string> = {
  [VALID_USER]: 'Jose Manuel Mejia Medina',
};

export interface AuthenticatedUser {
  username: string;
  displayName: string;
  role: string;
  area: string;
}

interface LoginViewProps {
  skipIntro?: boolean;
  onLoginSuccess: (user: AuthenticatedUser) => void;
}

export function LoginView({ skipIntro = false, onLoginSuccess }: LoginViewProps) {
  const [stage, setStage] = useState<'intro' | 'login'>(skipIntro ? 'login' : 'intro');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [burst, setBurst] = useState(0);
  const [remember, setRemember] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  const isLogin = stage === 'login';
  const recognizedName = USER_DISPLAY_NAMES[email.trim()]?.split(' ').slice(0, 3).join(' ') ?? null;

  const nameOffset = recognizedName ? 18 : 0;
  const nameTransition = reduceMotion ? { duration: 0 } : NAME_TRANSITION;

  useEffect(() => {
    try {
      const savedRaw = window.localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as { username?: string; password?: string };
        if (parsed.username) setEmail(parsed.username);
        if (parsed.password) setPassword(parsed.password);
        setRemember(true);
      }
    } catch {
      // Ignorar errores de almacenamiento local
    }
  }, []);

  useEffect(() => {
    if (skipIntro) {
      setStage('login');
      window.electronAPI?.setTitleBar({
        color: '#00000000',
        symbolColor: '#FFFFFF',
      });
      return;
    }

    // Durante la intro, barra superior integrada en blanco puro (#FFFFFF)
    window.electronAPI?.setTitleBar({
      color: '#FFFFFF',
      symbolColor: '#CBD5E1',
    });

    const stopSound = playIntroSound();

    // Inicia la transición continua de la Intro hacia el Login a los 3.15s
    const morphTimer = window.setTimeout(() => {
      setStage('login');
    }, 3150);

    // Sincroniza los íconos de ventana de Windows cuando se descubre el océano
    const titleBarTimer = window.setTimeout(() => {
      window.electronAPI?.setTitleBar({
        color: '#00000000',
        symbolColor: '#FFFFFF',
      });
    }, 3500);

    return () => {
      window.clearTimeout(morphTimer);
      window.clearTimeout(titleBarTimer);
      stopSound();
    };
  }, [skipIntro]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanUser = email.trim();
    if (!cleanUser || !password) return;

    if (cleanUser === VALID_USER && password === VALID_PASS) {
      setErrorMessage(null);
      try {
        if (remember) {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ username: cleanUser, password })
          );
        } else {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // Ignorar errores de almacenamiento local
      }

      onLoginSuccess({
        username: VALID_USER,
        displayName: USER_DISPLAY_NAMES[VALID_USER],
        role: 'Digitador',
        area: 'Área de Costos y Presupuestos',
      });
      return;
    }

    setErrorMessage('Usuario o contraseña incorrectos.');
  };

  return (
    <div
      className="relative flex h-screen w-screen items-center justify-center overflow-hidden select-none"
      style={BACKGROUND_STYLE}
    >
      {/* Controles de ventana personalizados sin sombreado de fondo al pasar el cursor */}
      <WindowControls tone={isLogin ? 'login' : 'intro'} />
      {/* Capa de negro puro al 5% sobre la fotografía */}
      <div className="pointer-events-none absolute inset-0 bg-black/5" />

      {/* Velo blanco exterior: mantiene el marco 100% #FFFFFF puro durante la intro y descubre suavemente el océano */}
      <motion.div
        className="pointer-events-none absolute inset-0 z-10 bg-[#FFFFFF]"
        initial={{ opacity: 1 }}
        animate={{ opacity: isLogin ? 0 : 1 }}
        transition={{ duration: 1.1, ease: EASE_SILK }}
      />

      {/* Contenedor principal ampliado; su sombra negra X:0 Y:2 emerge suavemente al pasar al Login */}
      <motion.div
        className="relative z-20 h-[92%] max-h-[960px] min-h-[580px] w-[96%] max-w-[1640px] overflow-hidden"
        initial={{
          boxShadow: '0px 2px 26px rgba(0, 0, 0, 0), 0px 2px 6px rgba(0, 0, 0, 0)',
        }}
        animate={{
          boxShadow: isLogin
            ? '0px 2px 26px rgba(0, 0, 0, 0.76), 0px 2px 6px rgba(0, 0, 0, 0.58)'
            : '0px 2px 26px rgba(0, 0, 0, 0), 0px 2px 6px rgba(0, 0, 0, 0)',
        }}
        transition={{ duration: 1.15, ease: EASE_SILK }}
      >
        {/* Capa fotográfica interior alineada con el fondo exterior (predecodificada desde el inicio sin parpadeo) */}
        <div className="absolute inset-0" style={BACKGROUND_STYLE} />

        {/* Capa de negro puro al 5% sobre la fotografía */}
        <div className="pointer-events-none absolute inset-0 bg-black/5" />

        {/* El panel blanco se repliega hasta el ancho del formulario. */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-white"
          initial={{
            x: '0%',
            filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0))',
          }}
          animate={{
            x: isLogin ? '65.5%' : '0%',
            filter: isLogin
              ? 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.48))'
              : 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0))',
          }}
          transition={{
            x: { duration: 1.25, ease: EASE_SILK },
            filter: { duration: 0.9, delay: isLogin ? 0.12 : 0, ease: EASE_SILK },
          }}
        />

        <AnimatePresence>
          {!isLogin && (
            <motion.div
              key="intro-logo"
              className="pointer-events-none absolute left-1/2 top-1/2 z-30 w-[min(72vw,520px)] -translate-x-1/2 -translate-y-1/2"
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
            >
              <ArcoIrisLogo animated={!reduceMotion} className="block h-auto w-full" />
            </motion.div>
          )}
        </AnimatePresence>
        {isLogin && (
          <div
            className="absolute bottom-[3.5%] left-[12.5%] translate-x-[6px] z-30 w-[min(31.5vw,470px)]"
            style={{ filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.85))' }}
          >
            <LoginLogo sidebarAnimated={!reduceMotion} variant="onDark" className="block h-auto w-full" />
          </div>
        )}

        {/* LADO DERECHO: Columna centrada del formulario con entrada escalonada suave */}
        <motion.div
          className={`relative z-[25] ml-auto flex h-full w-[34.5%] min-w-[330px] flex-col items-center justify-center px-8 ${
            isLogin ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: isLogin ? 1 : 0 }}
          transition={{ duration: 0.4, delay: isLogin ? 0.36 : 0 }}
        >
          <motion.div
            className="mb-8 flex flex-col items-center text-center"
            initial={{ opacity: 0, y: 16 }}
            animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.65, delay: 0.42, ease: EASE_SILK }}
          >
            <motion.div
              className="relative flex flex-col items-center"
              initial={false}
              animate={{ y: -nameOffset }}
              transition={nameTransition}
            >
              <h1
                className="text-center text-[27px] uppercase leading-tight tracking-[0.06em] text-[#000000]"
                style={{
                  fontFamily: "'Dela Gothic One', 'Montserrat', system-ui, sans-serif",
                  fontWeight: 400,
                }}
              >
                Bienvenido
              </h1>

              <AnimatePresence initial={false}>
                {recognizedName && (
                  <motion.p
                    key={recognizedName}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={nameTransition}
                    className="absolute top-full mt-0.5 whitespace-nowrap py-0.5 text-center text-[clamp(21px,1.9vw,26px)] uppercase leading-tight text-[#000000]"
                    style={{
                      fontFamily: "'Montserrat', system-ui, sans-serif",
                      fontWeight: 700,
                    }}
                  >
                    {recognizedName.toLocaleUpperCase('es-PE')}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>

          <motion.form
            initial={false}
            animate={{ y: nameOffset }}
            transition={nameTransition}
            onSubmit={handleSubmit}
            className="flex w-full max-w-[325px] flex-col items-center space-y-5"
          >
            {/* Contenedor de usuario en BLANCO con zoom leve y natural en hover/focus y sombra negra X:0 Y:2 */}
            <motion.div
              className="w-full"
              initial={{ opacity: 0, y: 15 }}
              animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 15 }}
              transition={{ duration: 0.65, delay: 0.50, ease: EASE_SILK }}
            >
              <div className="input-pill-zoom relative flex h-[59px] w-full items-center rounded-full bg-white">
                <Icon
                  icon={userIcon}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-5 size-6 text-neutral-600"
                />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Usuario o correo"
                  autoComplete="username"
                  required
                  className="input-montserrat h-full w-full rounded-full bg-transparent pl-[56px] pr-5 text-[14px] font-medium text-black placeholder-neutral-500 outline-none"
                />
              </div>
            </motion.div>

            {/* Contenedor de contraseña en BLANCO con zoom leve y natural en hover/focus y sombra negra X:0 Y:2 */}
            <motion.div
              className="w-full"
              initial={{ opacity: 0, y: 15 }}
              animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 15 }}
              transition={{ duration: 0.65, delay: 0.58, ease: EASE_SILK }}
            >
              <div className="input-pill-zoom relative flex h-[59px] w-full items-center rounded-full bg-white">
                <Icon
                  icon={lockIcon}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-5 size-6 text-neutral-600"
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Contraseña"
                  autoComplete="current-password"
                  required
                  className="input-montserrat h-full w-full rounded-full bg-transparent pl-[56px] pr-14 text-[14px] font-medium text-black placeholder-neutral-500 outline-none"
                />
                {password.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 grid size-11 cursor-pointer place-items-center rounded-full text-neutral-400 transition hover:text-black"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            </motion.div>

            {/* Opción de recordar alineada a la IZQUIERDA y SIN subrayado en "este equipo." */}
            <motion.div
              className="flex w-full items-center justify-start pl-1.5 pt-0.5"
              initial={{ opacity: 0, y: 12 }}
              animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: 0.6, delay: 0.66, ease: EASE_SILK }}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={remember}
                onClick={() => {
                  setRemember((v) => !v);
                  if (!reduceMotion) setBurst((v) => v + 1);
                }}
                className="input-montserrat flex cursor-pointer items-center gap-2.5 text-left text-[13px] leading-tight text-neutral-700"
              >
                <span
                  className={`relative flex size-[23px] shrink-0 items-center justify-center rounded-[5px] transition-colors ${
                    remember ? 'bg-[#005bff]' : 'bg-neutral-200'
                  }`}
                  style={{ boxShadow: '0px 2px 3px rgba(0, 0, 0, 0.32)' }}
                >
                  {remember && <Check className="size-4 text-white" strokeWidth={3} />}
                  {burst > 0 && !reduceMotion && <RememberConfetti key={burst} />}
                </span>
                <span>
                  Recordar contraseña en este equipo.
                </span>
              </button>
            </motion.div>

            {/* Botón centrado INGRESAR con efecto de zoom natural y sombra negra X:0 Y:2 */}
            <motion.div
              className="flex w-full justify-center pt-2.5"
              initial={{ opacity: 0, y: 14 }}
              animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              transition={{ duration: 0.65, delay: 0.74, ease: EASE_SILK }}
            >
              <button
                type="submit"
                className="btn-ingresar-zoom input-montserrat flex h-[60px] w-[230px] cursor-pointer items-center justify-center rounded-full bg-[#005bff] text-[13.5px] font-bold uppercase tracking-[0.07em] text-white"
              >
                INGRESAR
              </button>
            </motion.div>

            {errorMessage && (
              <motion.p
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                className="pt-1 text-center text-[11.5px] font-semibold text-[#DC2626]"
              >
                {errorMessage}
              </motion.p>
            )}
          </motion.form>
        </motion.div>
      </motion.div>
    </div>
  );
}
