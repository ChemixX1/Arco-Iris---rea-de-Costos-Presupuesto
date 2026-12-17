import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { playIntroSound } from '../utils/introAudio';

interface IntroSplashProps {
  onComplete: () => void;
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  useEffect(() => {
    // Mantiene la barra superior integrada en blanco puro durante toda la intro
    window.electronAPI?.setTitleBar({
      color: '#FFFFFF',
      symbolColor: '#CBD5E1',
    });

    const stopSound = playIntroSound();

    const timer = window.setTimeout(() => {
      onComplete();
    }, 3600);

    return () => {
      window.clearTimeout(timer);
      stopSound();
    };
  }, [onComplete]);

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#FFFFFF] select-none"
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.02,
        transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
      }}
    >
      {/* Únicamente el contenido exacto del logo renderizado en máxima definición vectorial */}
      <div className="w-[min(72vw,520px)] flex items-center justify-center">
        <ArcoIrisLogo animated className="w-full h-auto block" />
      </div>
    </motion.div>
  );
}
