import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

// Register lightweight PWA Service Worker (skip inside Capacitor native Android/iOS shell)
const isCapacitorNative =
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

if (isCapacitorNative) {
  // Native MainActivity already applies exact status/navigation bar insets; prevent WebView CSS double-padding
  document.documentElement.classList.add('capacitor-native');
}

if ('serviceWorker' in navigator && import.meta.env.PROD && !isCapacitorNative) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
