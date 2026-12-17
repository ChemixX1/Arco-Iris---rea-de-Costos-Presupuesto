import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LoginView, type AuthenticatedUser } from './components/LoginView';
import { HomeMenuView } from './components/HomeMenuView';

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [hasLoggedInOnce, setHasLoggedInOnce] = useState(false);

  const handleLoginSuccess = (user: AuthenticatedUser) => {
    setHasLoggedInOnce(true);
    setCurrentUser(user);
  };

  const handleLogout = () => {
    setCurrentUser(null);
  };

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        currentUser ? 'bg-[#0D0D0F]' : 'bg-white'
      }`}
    >
      {/* Zona superior de arrastre nativa para ventana sin marco en Electron */}
      <div className="app-drag-region fixed top-0 right-36 left-0 z-50 h-9" />

      <AnimatePresence mode="wait">
        {currentUser ? (
          <motion.div
            key="home-menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="h-full w-full"
          >
            <HomeMenuView user={currentUser} onLogout={handleLogout} />
          </motion.div>
        ) : (
          <motion.div
            key="login-view"
            initial={hasLoggedInOnce ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="h-full w-full"
          >
            <LoginView
              skipIntro={hasLoggedInOnce}
              onLoginSuccess={handleLoginSuccess}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
