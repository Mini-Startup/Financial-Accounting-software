'use client';

import React from 'react';
import {
  Users,
  ScrollText,
  Globe,
  Coins,
  Calendar,
  Percent,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { useRightPanel, type RightPanelKey } from '@/context/RightPanelContext';
import { usePermissions } from '@/context/AuthPermissionsContext';
import { cn } from '@/utils/cn';

interface RailItem {
  key: RightPanelKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  features: string[];
}

const RAIL_ITEMS: RailItem[] = [
  { key: 'clients-brokers', label: 'Clients & Brokers', icon: Users, features: ['CLIENTS', 'BROKERS'] },
  { key: 'scripts', label: 'Scripts', icon: ScrollText, features: ['SCRIPTS'] },
  { key: 'exchanges', label: 'Exchanges', icon: Globe, features: ['EXCHANGES'] },
  { key: 'currencies', label: 'Currencies', icon: Coins, features: ['CURRENCIES'] },
  { key: 'expiry-dates', label: 'Expiry Dates', icon: Calendar, features: ['EXPIRY_DATES'] },
  { key: 'brokerage', label: 'Brokerage', icon: Percent, features: ['BROKERAGE'] },
  { key: 'accounts', label: 'Accounts', icon: Layers, features: ['ACCOUNT_MASTER'] },
  { key: 'closing-rates', label: 'Closing Rates', icon: TrendingUp, features: ['CLOSING_RATES'] },
];

export function RightIconRail() {
  const { activePanel, togglePanel, isDisabledForRoute } = useRightPanel();
  const { hasFeature } = usePermissions();

  const visibleItems = RAIL_ITEMS.filter((item) =>
    item.features.some((f) => hasFeature(f))
  );

  if (visibleItems.length === 0) return null;

  return (
    <aside
      aria-label="Quick Reference Panel"
      className="hidden md:flex flex-col items-center w-12 shrink-0 py-2 gap-1.5 select-none bg-transparent"
    >
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const isActive = activePanel === item.key;
        const isDisabled = isDisabledForRoute(item.key);

        return (
          <UniversalTooltip
            key={item.key}
            content={isDisabled ? `${item.label} (open in main view)` : item.label}
            side="left"
            delayMs={150}
          >
            <button
              type="button"
              onClick={() => togglePanel(item.key)}
              disabled={isDisabled}
              aria-label={item.label}
              aria-pressed={isActive}
              className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150',
                isDisabled
                  ? 'text-blue-300/35 cursor-not-allowed'
                  : isActive
                  ? 'bg-white text-[#0A1B4D] shadow-md scale-[1.03] cursor-pointer'
                  : 'text-blue-100/85 hover:text-white hover:bg-white/14 active:scale-[0.95] cursor-pointer'
              )}
            >
              <Icon className="w-[17px] h-[17px] stroke-[1.9]" />
            </button>
          </UniversalTooltip>
        );
      })}
    </aside>
  );
}
