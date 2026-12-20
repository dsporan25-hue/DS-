import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Register service worker only in browser/PWA mode (Android APK already bundles all assets offline)
const isBundledAndroidApp =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'appassets.androidplatform.net' ||
    Boolean((window as unknown as { AndroidBridge?: unknown }).AndroidBridge));

if (!isBundledAndroidApp) {
  registerSW({ immediate: true });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((reg) => reg.unregister()))
      .catch(() => {});
  } catch {
    // Ignore in restricted WebViews
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
