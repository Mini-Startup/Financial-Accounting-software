'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export function RouteScrollReset() {
  const pathname = usePathname();

  useEffect(() => {
    // Reset scroll on the main scrollable container and guard outer layout wrappers
    const mainEl = document.getElementById('main-content-scroll') || document.querySelector('main');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      mainEl.scrollTop = 0;
    }
    const shellRoot = document.getElementById('app-shell-root');
    if (shellRoot) {
      shellRoot.scrollTop = 0;
      shellRoot.scrollLeft = 0;
    }
    const mainIsland = document.getElementById('app-main-island');
    if (mainIsland) {
      mainIsland.scrollTop = 0;
      mainIsland.scrollLeft = 0;
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    // Also reset window scroll
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}
