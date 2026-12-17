import { useCallback, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { IntroSplash } from './components/IntroSplash';
import { LoginView } from './components/LoginView';

export function App() {
  const [phase, setPhase] = useState<'intro' | 'login'>('intro');
  const [introRunId, setIntroRunId] = useState(0);

  const handleIntroComplete = useCallback(() => {
    setPhase('login');
  }, []);

  const handleReplayIntro = useCallback(() => {
    setIntroRunId((id) => id + 1);
    setPhase('intro');
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-white">
      {/* Zona superior de arrastre nativa para ventana sin marco en Electron */}
      <div className="app-drag-region fixed top-0 left-0 right-36 z-50 h-9" />

      <AnimatePresence mode="wait">
        {phase === 'intro' ? (
          <IntroSplash key={`intro-${introRunId}`} onComplete={handleIntroComplete} />
        ) : (
          <LoginView key="login" onReplayIntro={handleReplayIntro} />
        )}
      </AnimatePresence>
    </div>
  );
}
