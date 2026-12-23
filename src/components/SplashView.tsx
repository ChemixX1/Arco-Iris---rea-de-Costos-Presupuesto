import { useEffect, useLayoutEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArcoIrisLogo } from './ArcoIrisLogo';
import { playIntroSound } from '../utils/introAudio';

const INTRO_MS = 3150;
const REDUCED_INTRO_MS = 700;

interface SplashViewProps {
  onFinished?: () => void;
}

export function SplashView({ onFinished }: SplashViewProps) {
  const reduceMotion = useReducedMotion();
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useLayoutEffect(() => {
    const previous = {
      html: document.documentElement.style.backgroundColor,
      body: document.body.style.backgroundColor,
    };
    document.documentElement.style.backgroundColor = '#000000';
    document.body.style.backgroundColor = '#000000';
    return () => {
      document.documentElement.style.backgroundColor = previous.html;
      document.body.style.backgroundColor = previous.body;
    };
  }, []);

  useEffect(() => {
    const stopSound = reduceMotion ? () => {} : playIntroSound();
    const wait = reduceMotion ? REDUCED_INTRO_MS : INTRO_MS;
    const timer = window.setTimeout(() => {
      if (window.electronAPI?.isSplash && window.electronAPI.finishSplash) {
        void window.electronAPI.finishSplash();
        return;
      }
      onFinishedRef.current?.();
    }, wait);

    return () => {
      window.clearTimeout(timer);
      stopSound();
    };
  }, [reduceMotion]);

  return (
    <div className="app-drag-region relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black select-none">
      <motion.div
        className="w-[min(78vw,400px)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }}
      >
        <ArcoIrisLogo animated={!reduceMotion} variant="onDark" className="block h-auto w-full" />
      </motion.div>
    </div>
  );
}
