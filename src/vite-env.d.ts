/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    formats: import('./formats').FormatsAPI;
    quotes: import('./quotes').QuotesAPI;
    platform: string;
    isSplash: boolean;
    finishSplash: () => Promise<void>;
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    isMaximized: () => Promise<boolean>;
    close: () => Promise<void>;
    onMaximizedChanged: (callback: (maximized: boolean) => void) => () => void;
    setTitleBar: (opts: { color: string; symbolColor: string }) => Promise<void>;
  };
}
