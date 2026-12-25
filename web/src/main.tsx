import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { isCapacitorNative } from './utils/format';

// Register lightweight PWA Service Worker (skip inside Capacitor native Android/iOS shell)
const nativePlatform = isCapacitorNative();

if (nativePlatform) {
  // Native MainActivity already applies exact status/navigation bar insets; prevent WebView CSS double-padding
  document.documentElement.classList.add('capacitor-native');
}

if ('serviceWorker' in navigator && import.meta.env.PROD && !nativePlatform) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const PRELOAD_RELOAD_KEY = 'travel_ledger_preload_reloaded_at';

// Auto-recover once if a stale tab requests a hashed JS/CSS chunk removed by a newer deployment
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0);
    const now = Date.now();
    if (!last || now - last > 15_000) {
      sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
      event.preventDefault();
      window.location.reload();
    }
  } catch {
    // ignore storage errors
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
