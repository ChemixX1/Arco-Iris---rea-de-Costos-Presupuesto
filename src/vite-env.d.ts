/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    quotes: import('./quotes').QuotesAPI;
    platform: string;
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    isMaximized: () => Promise<boolean>;
    close: () => Promise<void>;
    onMaximizedChanged: (callback: (maximized: boolean) => void) => () => void;
    setTitleBar: (opts: { color: string; symbolColor: string }) => Promise<void>;
  };
}
