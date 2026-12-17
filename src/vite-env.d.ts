/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    platform: string;
    setTitleBar: (opts: { color: string; symbolColor: string }) => Promise<void>;
  };
}
