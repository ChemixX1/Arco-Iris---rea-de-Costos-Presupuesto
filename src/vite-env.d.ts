/// <reference types="vite/client" />

interface Window {
  electronAPI?: {
    formats: import('./formats').FormatsAPI;
    quotes: import('./quotes').QuotesAPI;
    updates: {
      status: () => Promise<{
        state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
        version?: string;
        percent?: number;
        message?: string;
      }>;
      check: () => Promise<{
        state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
        version?: string;
        percent?: number;
        message?: string;
      }>;
      download: () => Promise<{
        state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
        version?: string;
        percent?: number;
        message?: string;
      }>;
      install: () => Promise<void>;
      onStatus: (callback: (status: {
        state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
        version?: string;
        percent?: number;
        message?: string;
      }) => void) => () => void;
    };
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
