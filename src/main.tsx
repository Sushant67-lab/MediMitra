import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

declare global {
  interface Window {
    __MEDIMITRA_MOUNTED__?: boolean;
    gm_authFailure?: () => void;
  }
}

// Google Maps Platform Two-Tier Quota & Auth Failure Detection (Case A)
const notifyQuotaExceeded = (reason: string) => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason } }));
};

window.gm_authFailure = () => notifyQuotaExceeded('gm_authFailure');

const origError = console.error;
console.error = (...args: unknown[]) => {
  const msg = args.map(String).join(' ');
  const lower = msg.toLowerCase();
  const isFirebaseError =
    lower.includes('firestore') || lower.includes('firebase') || lower.includes('googlecloud');
  if (
    !isFirebaseError &&
    (msg.includes('OverQuotaMapError') ||
      msg.includes('OVER_QUERY_LIMIT') ||
      (msg.includes('RESOURCE_EXHAUSTED') && lower.includes('maps')))
  ) {
    notifyQuotaExceeded(msg);
  }
  origError.apply(console, args);
};

const rootEl = document.getElementById('root')!;
createRoot(rootEl).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
window.__MEDIMITRA_MOUNTED__ = true;
