import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/audiowide/latin-400.css';
import './index.css';
import { App } from './App';
import { ConfirmationProvider } from './components/ConfirmationDialog';
import { SplashView } from './components/SplashView';

function Root() {
  const electronSplash = window.electronAPI?.isSplash === true;
  const previewSplash = new URLSearchParams(window.location.search).get('splash') === '1';
  const [previewDone, setPreviewDone] = useState(false);

  if (electronSplash) {
    return <SplashView />;
  }

  if (previewSplash && !previewDone) {
    return <SplashView onFinished={() => setPreviewDone(true)} />;
  }

  return (
    <ConfirmationProvider>
      <App />
    </ConfirmationProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
