import { lazy, Suspense, useEffect, useState } from 'react';
import { App } from './App';
import { isDevelopersPath } from './utils/navigation';

const LazyDevelopersPage = lazy(() =>
  import('./pages/DevelopersPage/DevelopersPage').then((mod) => ({
    default: mod.DevelopersPage,
  }))
);

export function AppRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (isDevelopersPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: '100dvh',
              background: 'var(--bg-canvas)',
              color: 'var(--ink-muted)',
              display: 'grid',
              placeItems: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
            }}
            role="status"
            aria-busy="true"
          >
            Loading API &amp; MCP…
          </div>
        }
      >
        <LazyDevelopersPage />
      </Suspense>
    );
  }

  return <App />;
}
