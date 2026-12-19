'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { usePathname } from 'next/navigation';

export type RightPanelKey =
  | 'clients-brokers'
  | 'scripts'
  | 'exchanges'
  | 'currencies'
  | 'expiry-dates'
  | 'brokerage'
  | 'accounts'
  | 'closing-rates';

const PANEL_ROUTE_MAP: Record<RightPanelKey, string[]> = {
  'clients-brokers': ['/clients', '/brokers'],
  scripts: ['/scripts'],
  exchanges: ['/exchanges'],
  currencies: ['/currencies'],
  'expiry-dates': ['/expiry-dates'],
  brokerage: ['/brokerage'],
  accounts: ['/account-master'],
  'closing-rates': ['/closing-rates'],
};

export function isPanelMatchingRoute(panelKey: RightPanelKey, pathname: string | null): boolean {
  if (!pathname) return false;
  return PANEL_ROUTE_MAP[panelKey].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

interface RightPanelContextType {
  activePanel: RightPanelKey | null;
  openPanel: (key: RightPanelKey) => void;
  closePanel: () => void;
  togglePanel: (key: RightPanelKey) => void;
  isDisabledForRoute: (key: RightPanelKey) => boolean;
}

const RightPanelContext = createContext<RightPanelContextType>({
  activePanel: null,
  openPanel: () => {},
  closePanel: () => {},
  togglePanel: () => {},
  isDisabledForRoute: () => false,
});

export function RightPanelProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [activePanel, setActivePanel] = useState<RightPanelKey | null>(null);

  // Auto-close drawer if the user navigates onto the matching full page
  useEffect(() => {
    if (activePanel && isPanelMatchingRoute(activePanel, pathname)) {
      setActivePanel(null);
    }
  }, [pathname, activePanel]);

  const isDisabledForRoute = useCallback(
    (key: RightPanelKey) => isPanelMatchingRoute(key, pathname),
    [pathname]
  );

  const openPanel = useCallback(
    (key: RightPanelKey) => {
      if (isPanelMatchingRoute(key, pathname)) return;
      setActivePanel(key);
    },
    [pathname]
  );

  const closePanel = useCallback(() => setActivePanel(null), []);

  const togglePanel = useCallback(
    (key: RightPanelKey) => {
      if (isPanelMatchingRoute(key, pathname)) return;
      setActivePanel((prev) => (prev === key ? null : key));
    },
    [pathname]
  );

  return (
    <RightPanelContext.Provider
      value={{ activePanel, openPanel, closePanel, togglePanel, isDisabledForRoute }}
    >
      {children}
    </RightPanelContext.Provider>
  );
}

export function useRightPanel() {
  return useContext(RightPanelContext);
}
