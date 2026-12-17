import { LoginView } from './components/LoginView';

export function App() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-white">
      {/* Zona superior de arrastre nativa para ventana sin marco en Electron */}
      <div className="app-drag-region fixed top-0 right-36 left-0 z-50 h-9" />

      <LoginView />
    </div>
  );
}
