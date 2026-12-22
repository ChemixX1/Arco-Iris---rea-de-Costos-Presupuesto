import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/audiowide/latin-400.css';
import './index.css';
import { App } from './App';
import { ConfirmationProvider } from './components/ConfirmationDialog';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfirmationProvider>
      <App />
    </ConfirmationProvider>
  </StrictMode>
);
