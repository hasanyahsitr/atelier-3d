import type { MouseEvent } from 'react';

export const DEV_ROUTE_PATHS = new Set(['/developers', '/mcp', '/api-docs']);

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

export function isDevelopersPath(pathname: string): boolean {
  return DEV_ROUTE_PATHS.has(normalizePathname(pathname));
}

export function navigateTo(path: string): void {
  if (typeof window === 'undefined') return;
  const target = new URL(path, window.location.origin);
  const next = `${target.pathname}${target.search}${target.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.pushState(null, '', next);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export function handleSpaLinkClick(e: MouseEvent<HTMLAnchorElement>, path: string): void {
  if (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  ) {
    return;
  }
  e.preventDefault();
  navigateTo(path);
}
