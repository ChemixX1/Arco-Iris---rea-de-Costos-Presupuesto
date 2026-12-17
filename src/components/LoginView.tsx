import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Lock, RotateCcw, User, ArrowRight, CheckCircle2 } from 'lucide-react';
import { ArcoIrisLogo } from './ArcoIrisLogo';

interface LoginViewProps {
  onReplayIntro: () => void;
}

export function LoginView({ onReplayIntro }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  useEffect(() => {
    window.electronAPI?.setTitleBar({
      color: '#F8FAFC',
      symbolColor: '#475569',
    });
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;
    setSubmittedNotice(true);
    window.setTimeout(() => setSubmittedNotice(false), 3200);
  };

  return (
    <motion.div
      className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#F8FAFC] px-6 py-10 text-slate-800"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Sutil acento superior institucional */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[3px]"
        style={{
          background:
            'linear-gradient(90deg, #7E7E7E 0%, #B7B7B7 14%, #CF151D 28%, #FBA11B 48%, #FCE66E 64%, #33C2DD 80%, #172F87 100%)',
        }}
      />

      <motion.div
        className="w-full max-w-[420px] rounded-2xl border border-slate-200/90 bg-white px-9 py-10 shadow-[0_12px_40px_-12px_rgba(19,32,53,0.08)]"
        initial={{ opacity: 0, y: 14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Logo corporativo HD */}
        <div className="mb-7 flex flex-col items-center">
          <ArcoIrisLogo className="h-auto w-52 select-none" />
          <div className="mt-5 text-center">
            <h1 className="text-lg font-semibold tracking-tight text-[#132035]">
              Iniciar sesión
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Ingrese sus credenciales para acceder a la plataforma
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Usuario o correo corporativo
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="usuario@arcoiris.com"
                autoComplete="username"
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#132035] focus:bg-white focus:ring-3 focus:ring-[#132035]/10"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#132035] focus:bg-white focus:ring-3 focus:ring-[#132035]/10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-600"
                tabIndex={-1}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#132035]"
              />
              Recordar sesión
            </label>
            <span className="text-xs text-slate-400">Área Costos &amp; Presupuesto</span>
          </div>

          <button
            type="submit"
            className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#132035] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#1c2f4d] active:scale-[0.99]"
          >
            <span>Ingresar</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {submittedNotice && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Vista de acceso validada (módulo principal pendiente de etapa siguiente).</span>
            </motion.div>
          )}
        </form>
      </motion.div>

      {/* Control discreto para volver a reproducir y verificar la intro y el sonido */}
      <button
        type="button"
        onClick={onReplayIntro}
        className="app-no-drag mt-6 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-500 shadow-2xs transition hover:border-slate-300 hover:text-[#132035]"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>Repetir intro</span>
      </button>
    </motion.div>
  );
}
