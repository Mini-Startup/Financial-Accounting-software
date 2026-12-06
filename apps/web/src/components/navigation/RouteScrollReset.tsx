'use client';

import { useEffect, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { consumePendingMutation } from '@/utils/apiClient';

export function RouteScrollReset() {
  const pathname = usePathname();
  const router = useRouter();
  const [, startTransition] = useTransition();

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

    // If any mutation happened before navigating to this route, force fresh server data
    if (consumePendingMutation()) {
      startTransition(() => {
        router.refresh();
      });
    }
  }, [pathname, router]);

  useEffect(() => {
    let timer: number | null = null;
    const handleMutation = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        startTransition(() => {
          router.refresh();
        });
      }, 150);
    };
    window.addEventListener('bizzmate:data-mutated', handleMutation);
    return () => {
      window.removeEventListener('bizzmate:data-mutated', handleMutation);
      if (timer) window.clearTimeout(timer);
    };
  }, [router]);

  return null;
}
