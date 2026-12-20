'use client';

import React, { useMemo, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import {
  Menu,
  Search,
  Command,
  Trash2,
  Settings,
} from 'lucide-react';
import { FinTrackLogo } from '@/components/brand/FinTrackLogo';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { useTopBar } from '@/context/TopBarContext';
import { useTableSearch } from '@/context/TableSearchContext';
import { usePermissions } from '@/context/AuthPermissionsContext';
import { cn } from '@/utils/cn';

interface RouteMeta {
  section?: string;
  title: string;
}

const ROUTE_META: Record<string, RouteMeta> = {
  '/': { title: 'Dashboard' },
  '/trades': { section: 'Data', title: 'Trades' },
  '/trades/import': { section: 'Data', title: 'Import Trades' },
  '/closing-rates': { section: 'Data', title: 'Closing Rates' },
  '/reports/invoice': { section: 'Reports', title: 'Invoice Report' },
  '/reports/open-position': { section: 'Reports', title: 'Open Position Report' },
  '/reports/net-position': { section: 'Reports', title: 'Open Position Report' },
  '/reports/settlement-summary': { section: 'Reports', title: 'Settlement Summary' },
  '/settlement': { section: 'Reports', title: 'Settlement Operations' },
  '/ledger': { section: 'Financial', title: 'Ledger Report' },
  '/vouchers': { section: 'Financial', title: 'Voucher Entry' },
  '/trial-balance': { section: 'Financial', title: 'Trial Balance' },
  '/brokers': { section: 'Master', title: 'Brokers' },
  '/clients': { section: 'Master', title: 'Clients' },
  '/scripts': { section: 'Master', title: 'Scripts' },
  '/exchanges': { section: 'Master', title: 'Exchanges' },
  '/currencies': { section: 'Master', title: 'Currencies' },
  '/expiry-dates': { section: 'Master', title: 'Expiry Dates' },
  '/brokerage': { section: 'Master', title: 'Brokerage' },
  '/account-master': { section: 'Master', title: 'Accounts' },
  '/recycle-bin': { title: 'Recycle Bin' },
  '/settings': { title: 'Settings' },
  '/users': { section: 'Settings', title: 'Users & Roles' },
  '/file-import-rules': { section: 'Settings', title: 'File Import Rules' },
};

export function AppHeader() {
  const pathname = usePathname();
  const { config } = useTopBar();
  const { openModal, searchTriggerRef } = useTableSearch();
  const { hasFeature } = usePermissions();
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || '';
      setIsMac(/mac|iphone|ipad|ipod/i.test(platform));
    }
  }, []);

  const canSeeRecycleBin = hasFeature('RECYCLE_BIN');
  const canSeeSettings = hasFeature('USER_MANAGEMENT') || hasFeature('FILE_IMPORT_RULES');

  const breadcrumb = useMemo(() => {
    const cleanPath = pathname || '/';
    const matched = ROUTE_META[cleanPath];
    if (matched) {
      return {
        section: matched.section,
        title: config.title || matched.title,
      };
    }
    const fallback =
      cleanPath
        .split('/')
        .filter(Boolean)
        .map((seg) =>
          seg
            .replace(/-/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase())
        );
    if (fallback.length >= 2) {
      return {
        section: fallback[0],
        title: config.title || fallback[fallback.length - 1],
      };
    }
    return {
      section: undefined,
      title: config.title || fallback[0] || 'Dashboard',
    };
  }, [pathname, config.title]);

  const handleToggleSidebar = () => {
    window.dispatchEvent(new CustomEvent('fintrack-toggle-sidebar'));
  };

  const isRecycleActive = pathname === '/recycle-bin' || pathname?.startsWith('/recycle-bin/');
  const isSettingsActive =
    pathname === '/settings' ||
    pathname?.startsWith('/settings/') ||
    pathname?.startsWith('/users') ||
    pathname?.startsWith('/file-import-rules');

  return (
    <header
      id="fintrack-app-header"
      className="h-14 shrink-0 w-full pl-0 pr-3 sm:pr-3.5 flex items-center justify-between gap-2 sm:gap-3 bg-transparent text-white select-none z-40"
    >
      {/* Left Zone: Exact w-14 slot aligns hamburger on collapsed sidebar axis (x=28px), +15% logo/wordmark | +5% direct page name */}
      <div className="flex items-center min-w-0 shrink-0 max-w-[44vw]">
        <div className="w-14 h-14 flex items-center justify-center shrink-0">
          <UniversalTooltip content="Toggle sidebar" shortcut="[" side="bottom">
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-blue-100 hover:text-white hover:bg-white/12 active:scale-[0.95] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shrink-0"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-[19px] h-[19px] stroke-[2]" />
            </button>
          </UniversalTooltip>
        </div>

        <Link
          href="/"
          className="flex items-center shrink-0 hover:opacity-95 active:scale-[0.98] transition-all duration-150 pl-0.5 pr-1"
        >
          <FinTrackLogo variant="lockup" theme="dark" size={37} />
        </Link>

        {/* Vertical divider + Direct Page Name only (no breadcrumbs) */}
        <div className="hidden sm:flex items-center min-w-0">
          <span
            aria-hidden="true"
            className="h-6 w-px bg-white/25 mx-3 shrink-0"
          />
          <h1 className="text-[16px] sm:text-[16.5px] text-white font-semibold tracking-tight whitespace-nowrap truncate max-w-[220px] lg:max-w-[300px] leading-none">
            {breadcrumb.title}
          </h1>
        </div>
      </div>

      {/* Center Zone: Prominent Global Search Pill taking major space */}
      <div className="flex-1 flex justify-center min-w-0 px-1 sm:px-4">
        <UniversalTooltip
          content="Search & Command Center"
          shortcut={isMac ? '⌘K' : 'Ctrl K'}
          side="bottom"
        >
          <button
            ref={searchTriggerRef}
            id="fintrack-global-search-trigger"
            type="button"
            onClick={() => openModal('app')}
            className="w-full max-w-2xl h-9.5 px-3.5 rounded-xl bg-white/12 hover:bg-white/18 border border-white/18 hover:border-white/30 text-blue-100 hover:text-white flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer group active:scale-[0.99] shadow-2xs"
            aria-label="Search pages, clients, brokers, scripts, actions"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Search className="w-4 h-4 text-blue-200/90 group-hover:text-white shrink-0 transition-colors" />
              <span className="text-xs sm:text-[13px] text-blue-100/85 group-hover:text-white font-medium truncate">
                Search pages, clients, brokers, scripts, actions...
              </span>
            </div>
            <div className="hidden md:flex items-center gap-1 shrink-0">
              <kbd className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-white/12 border border-white/20 text-blue-100 font-medium flex items-center gap-0.5">
                {isMac ? (
                  <>
                    <Command className="w-2.5 h-2.5" />
                    <span>K</span>
                  </>
                ) : (
                  <span>Ctrl K</span>
                )}
              </kbd>
            </div>
          </button>
        </UniversalTooltip>
      </div>

      {/* Right Corner: Recycle Bin · Settings · Account Avatar */}
      <div className="flex items-center gap-1 shrink-0">
        {canSeeRecycleBin && (
          <UniversalTooltip content="Recycle Bin" side="bottom">
            <Link
              href="/recycle-bin"
              aria-label="Recycle Bin"
              className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95]',
                isRecycleActive
                  ? 'bg-white text-[#0A1B4D] shadow-sm'
                  : 'text-blue-100 hover:text-white hover:bg-white/12'
              )}
            >
              <Trash2 className="w-[17px] h-[17px] stroke-[1.9]" />
            </Link>
          </UniversalTooltip>
        )}

        {canSeeSettings && (
          <UniversalTooltip content="Settings & Administration" side="bottom">
            <Link
              href="/settings"
              aria-label="Settings"
              className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95]',
                isSettingsActive
                  ? 'bg-white text-[#0A1B4D] shadow-sm'
                  : 'text-blue-100 hover:text-white hover:bg-white/12'
              )}
            >
              <Settings className="w-[18px] h-[18px] stroke-[1.9]" />
            </Link>
          </UniversalTooltip>
        )}

        <div className="ml-1 w-9 h-9 flex items-center justify-center shrink-0">
          <UserButton
            appearance={{
              elements: {
                avatarBox: 'w-8 h-8 ring-2 ring-white/25 hover:ring-white/50 transition-all',
              },
            }}
          />
        </div>
      </div>
    </header>
  );
}
