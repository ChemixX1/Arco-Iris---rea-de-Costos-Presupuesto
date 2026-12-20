import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Icon } from '@iconify/react';
import identityCard from '@iconify-icons/hugeicons/identity-card';
import logout from '@iconify-icons/hugeicons/logout-03';
import photo from '../assets/profile-eye.jpeg';
import type { AuthenticatedUser } from './LoginView';
import './profileMenu.css';

function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {dark ? (
        <path fill="currentColor" d="M21.214 15.893C19.064 20.98 13.196 23.361 8.10803 21.212C3.02003 19.063 0.637032 13.195 2.78603 8.10701C3.55034 6.29524 4.83234 4.74933 6.47139 3.66297C8.11044 2.57661 10.0336 1.99813 12 2C12.2073 1.99991 12.4095 2.06422 12.5786 2.18405C12.7477 2.30387 12.8755 2.47329 12.9441 2.66888C13.0127 2.86446 13.0189 3.07653 12.9617 3.27577C12.9046 3.475 12.7869 3.65156 12.625 3.781C12.0314 4.2556 11.5446 4.85009 11.1964 5.52564C10.8482 6.2012 10.6464 6.94262 10.6043 7.70146C10.5621 8.46031 10.6805 9.21951 10.9518 9.92947C11.2231 10.6394 11.641 11.2842 12.1785 11.8216C12.7159 12.359 13.3606 12.777 14.0706 13.0482C14.7805 13.3195 15.5397 13.4379 16.2986 13.3958C17.0574 13.3536 17.7988 13.1519 18.4744 12.8036C19.1499 12.4554 19.7444 11.9686 20.219 11.375C20.349 11.2143 20.5256 11.0977 20.7245 11.0413C20.9233 10.9848 21.1348 10.9913 21.3298 11.0597C21.5249 11.1282 21.694 11.2553 21.814 11.4236C21.934 11.592 21.999 11.7933 22 12C22.0037 13.3374 21.7363 14.6618 21.214 15.893Z" />
      ) : (
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 6C15.31 6 18 8.69 18 12C18 15.31 15.31 18 12 18C8.69 18 6 15.31 6 12C6 8.69 8.69 6 12 6Z" />
          <path d="M12 21V22M21 12H22M12 3V2M3 12H2" />
          <path d="M18.5 18.5L19 19M18.5 5.5L19 5M5.5 5.5L5 5M5.5 18.5L5 19" />
        </g>
      )}
    </svg>
  );
}

interface ProfileMenuProps {
  user: AuthenticatedUser;
  dark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function ProfileMenu({ user, dark, onToggleTheme, onLogout }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      trigger.current?.focus();
      setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={container} className="app-no-drag profile-menu">
      <button type="button" ref={trigger} className="profile-trigger" aria-label="Menú de perfil"
        aria-expanded={open} aria-controls={open ? 'profile-options' : undefined}
        onClick={() => setOpen(value => !value)}>
        <img src={photo} alt="" draggable={false} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.section id="profile-options" aria-label="Perfil" className="profile-options"
            initial={{ opacity: 0, y: -12, scale: .9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: .96, transition: { duration: reducedMotion ? 0 : .14 } }}
            transition={{ duration: reducedMotion ? 0 : .34, ease: [.2, .8, .2, 1] }}>
            <div className="profile-info">
              <img src={photo} alt="" draggable={false} />
              <div>
                <h2>{user.displayName}</h2>
                <p>{user.area}</p>
              </div>
            </div>
            <p className="profile-role">
              <Icon icon={identityCard} width={20} aria-hidden="true" />
              <span>Cargo: {user.role}</span>
            </p>
            <button type="button" role="switch" aria-checked={dark} className="profile-theme" onClick={onToggleTheme}>
              <ThemeIcon dark={dark} />
              Modo oscuro
              <span className="profile-switch" aria-hidden="true" />
            </button>
            <button type="button" className="profile-logout" onClick={onLogout}>
              <Icon icon={logout} width={21} aria-hidden="true" />
              Cerrar sesión
            </button>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
