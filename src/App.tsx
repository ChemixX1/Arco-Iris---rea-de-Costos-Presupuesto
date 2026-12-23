import { useState } from 'react';
import { LoginView, type AuthenticatedUser } from './components/LoginView';
import { HomeMenuView } from './components/HomeMenuView';

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);

  const handleLoginSuccess = (user: AuthenticatedUser) => {
    setCurrentUser(user);
  };

  const handleLogout = () => {
    setCurrentUser(null);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-white">
      {!currentUser && <div className="app-drag-region fixed top-0 right-36 left-0 z-50 h-9" />}
      {currentUser ? (
        <HomeMenuView user={currentUser} onLogout={handleLogout} />
      ) : (
        <LoginView onLoginSuccess={handleLoginSuccess} />
      )}
    </div>
  );
}
