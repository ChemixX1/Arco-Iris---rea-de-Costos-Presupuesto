import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Eye, EyeOff, Lock, User } from 'lucide-react';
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
import { RIGHT_ORGANIC_PANEL_PATH } from '../assets/jaggedPanelPath';
import { playIntroSound } from '../utils/introAudio';
import loginBg from '../assets/login-costa-bg.webp';

const BACKGROUND_STYLE = {
  backgroundImage: `url(${loginBg})`,
  backgroundSize: 'cover',
  backgroundPosition: 'left center',
  backgroundAttachment: 'fixed',
} as const;

const EASE_SILK: [number, number, number, number] = [0.22, 1, 0.36, 1];

const LOGO_TRAVEL_SECONDS = 1.85;

const STORAGE_KEY = 'arco_iris_remembered_credentials_v1';
const VALID_USER = '77101000';
const VALID_PASS = 'Djose.2021!!';

const USER_DISPLAY_NAMES: Record<string, string> = {
  [VALID_USER]: 'Jose Manuel Mejia',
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
  const [remember, setRemember] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  const isLogin = stage === 'login';
  const recognizedName = USER_DISPLAY_NAMES[email.trim()] ?? null;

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
        role: 'Costos & Presupuesto',
        area: 'Área Costos & Presupuesto',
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

        {/* PANEL BLANCO ORGÁNICO CONTINUO: durante la intro cubre el 100% en blanco puro (x: -70%) y al pasar al Login se repliega con su propio borde orgánico hacia la derecha (x: 0%) */}
        <motion.svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
          initial={{
            x: '-70%',
            filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0))',
          }}
          animate={{
            x: isLogin ? '0%' : '-70%',
            filter: isLogin
              ? 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.48))'
              : 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0))',
          }}
          transition={{
            x: { duration: 1.25, ease: EASE_SILK },
            filter: { duration: 0.9, delay: isLogin ? 0.12 : 0, ease: EASE_SILK },
          }}
        >
          <path d={RIGHT_ORGANIC_PANEL_PATH} fill="#FFFFFF" />
        </motion.svg>

        {/* El mismo SVG permanece visible al terminar el recorrido. */}
        <motion.div
          className="pointer-events-none absolute z-30"
          initial={false}
          animate={
            isLogin
              ? {
                  left: '8.5%',
                  top: '96.5%',
                  x: '0%',
                  y: '-100%',
                  width: 'min(31.5vw, 470px)',
                  filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.85))',
                }
              : {
                  left: '50%',
                  top: '50%',
                  x: '-50%',
                  y: '-50%',
                  width: 'min(72vw, 520px)',
                  filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0))',
                }
          }
          transition={{
            duration: reduceMotion ? 0 : LOGO_TRAVEL_SECONDS,
            ease: [0.37, 0.04, 0.22, 1],
          }}
        >
          <motion.div
            initial={{ y: 0 }}
            animate={isLogin && !reduceMotion ? { y: [0, -3, 0] } : { y: 0 }}
            transition={{
              delay: skipIntro ? 0 : LOGO_TRAVEL_SECONDS,
              duration: 8,
              ease: 'easeInOut',
              repeat: Infinity,
            }}
          >
            <ArcoIrisLogo
              animated={!skipIntro && !reduceMotion}
              variant={isLogin ? 'onDark' : 'default'}
              className="block h-auto w-full"
            />
          </motion.div>
        </motion.div>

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
                  initial={{ opacity: 0, y: -4, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto', marginTop: 2 }}
                  exit={{ opacity: 0, y: -4, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.35, ease: EASE_SILK }}
                  className="overflow-hidden whitespace-nowrap py-0.5 text-center text-[clamp(21px,1.9vw,26px)] uppercase leading-tight text-[#000000]"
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

          <form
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
              <div className="input-pill-zoom flex h-[53px] w-full items-center rounded-full border bg-[#FFFFFF] px-5">
                <User className="h-[19px] w-[19px] shrink-0 text-neutral-600" strokeWidth={2.1} />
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
                  className="input-montserrat w-full bg-transparent pl-3.5 text-[14px] font-medium text-black placeholder-neutral-500 outline-none"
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
              <div className="input-pill-zoom flex h-[53px] w-full items-center rounded-full border bg-[#FFFFFF] px-5">
                <Lock className="h-[18px] w-[18px] shrink-0 text-neutral-600" strokeWidth={2.1} />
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
                  className="input-montserrat w-full bg-transparent pl-3.5 pr-2 text-[14px] font-medium text-black placeholder-neutral-500 outline-none"
                />
                {password.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="cursor-pointer text-neutral-400 transition hover:text-black"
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
              className="flex w-full items-center justify-start gap-2.5 pl-1.5 pt-0.5"
              initial={{ opacity: 0, y: 12 }}
              animate={isLogin ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: 0.6, delay: 0.66, ease: EASE_SILK }}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={remember}
                onClick={() => setRemember((v) => !v)}
                className={`flex h-[20px] w-[20px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] transition ${
                  remember ? 'bg-[#1FD8C8]' : 'bg-neutral-200'
                }`}
                style={{
                  boxShadow: '0px 2px 3px rgba(0, 0, 0, 0.32)',
                }}
              >
                {remember && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
              </button>
              <span
                onClick={() => setRemember((v) => !v)}
                className="cursor-pointer text-[12px] leading-tight text-neutral-700"
              >
                Recordar contraseña en{' '}
                <span className="font-semibold text-[#17B8AC]">este equipo.</span>
              </span>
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
                className="btn-ingresar-zoom flex h-[45px] w-[168px] cursor-pointer items-center justify-center rounded-full bg-[#004BB1] text-[13.5px] font-bold uppercase tracking-[0.07em] text-white"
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
          </form>
        </motion.div>
      </motion.div>
    </div>
  );
}
