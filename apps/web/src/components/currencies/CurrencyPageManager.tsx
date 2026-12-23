'use client';

import { useState, useEffect } from 'react';
import { CurrencyDataTable } from './CurrencyDataTable';
import { CurrencyFormModal } from './CurrencyFormModal';
import { useTopBar } from '@/context/TopBarContext';
import { Plus } from 'lucide-react';
import { UniversalTooltip } from '../ui/UniversalTooltip';

export function CurrencyPageManager({ initialCurrencies }: { initialCurrencies: any[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const { setTopBar, resetTopBar } = useTopBar();

  // Keep TopBar clean with just the page title; action button lives inside TableToolbar
  useEffect(() => {
    setTopBar({ title: 'Currencies' });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  return (
    <div className="w-full h-[calc(100vh-4.25rem)] flex flex-col">
      <CurrencyDataTable
        currencies={initialCurrencies}
        actionSlot={
          <UniversalTooltip content="Add a new currency code">
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="h-8.5 px-3 bg-[#2652C8] hover:bg-[#1F42A3] text-white text-xs font-semibold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Currency</span>
            </button>
          </UniversalTooltip>
        }
      />

      {isAdding && (
        <CurrencyFormModal 
          onClose={() => setIsAdding(false)} 
        />
      )}
    </div>
  );
}
