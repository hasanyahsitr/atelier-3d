const DEFAULT_CF_BEACON_TOKEN = 'b62e706dfcac43baaeb2f98fd39ad5d9';
const PROD_ANALYTICS_HOST = 'atelier.hasanyahsi.com';
const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/**
 * Injects the cookie-free Cloudflare Web Analytics SPA beacon.
 * Only activates on the production host unless VITE_CF_ANALYTICS_TOKEN is explicitly provided,
 * keeping forks and local dev sessions out of production metrics.
 */
export function initAnalytics(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.querySelector('script[data-cf-beacon]')) return;

  const override = (import.meta.env.VITE_CF_ANALYTICS_TOKEN || '').trim();
  const isProdHost = window.location.hostname === PROD_ANALYTICS_HOST;
  const token = override || (isProdHost ? DEFAULT_CF_BEACON_TOKEN : '');
  if (!token) return;

  const script = document.createElement('script');
  script.defer = true;
  script.src = BEACON_SRC;
  script.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: true }));
  document.head.appendChild(script);
}
