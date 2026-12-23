'use client';
import { useState, useMemo, useEffect } from 'react';
import { BrokerageDataTable } from './BrokerageDataTable';
import { BrokerageFormModal } from './BrokerageFormModal';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { useTopBar } from '@/context/TopBarContext';
import { Plus } from 'lucide-react';
import { UniversalTooltip } from '../ui/UniversalTooltip';

export function BrokeragePageManager({ 
  initialBrokerages, 
  accounts, 
  scripts 
}: { 
  initialBrokerages: any[], 
  exchanges?: any[], 
  accounts: any[], 
  scripts: any[] 
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [filterAppliesTo, setFilterAppliesTo] = useState<'ALL' | 'CLIENT' | 'BROKER'>('ALL');
  const { setTopBar, resetTopBar } = useTopBar();

  // Keep TopBar clean with just the page title; action button & filter live inside TableToolbar
  useEffect(() => {
    setTopBar({ title: 'Brokerage Rules' });
    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  const appliesToOptions = useMemo(() => [
    { value: 'ALL', label: 'All (Client & Broker)' },
    { value: 'CLIENT', label: 'Clients Only' },
    { value: 'BROKER', label: 'Brokers Only' }
  ], []);

  const filteredBrokerages = initialBrokerages.filter(b => {
    if (filterAppliesTo !== 'ALL' && b.appliesTo !== filterAppliesTo) return false;
    return true;
  });

  return (
    <div className="w-full h-[calc(100vh-4.25rem)] flex flex-col">
      <BrokerageDataTable
        brokerages={filteredBrokerages}
        accounts={accounts}
        scripts={scripts}
        filterSlot={
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0 select-none">
            {(['ALL', 'CLIENT', 'BROKER'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterAppliesTo(tab)}
                className={
                  filterAppliesTo === tab
                    ? 'px-2.5 py-1 rounded-md text-xs font-bold bg-white text-slate-900 shadow-2xs cursor-pointer'
                    : 'px-2.5 py-1 rounded-md text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer'
                }
              >
                {tab === 'ALL' ? 'All' : tab === 'CLIENT' ? 'Clients' : 'Brokers'}
              </button>
            ))}
          </div>
        }
        actionSlot={
          <UniversalTooltip content="Add a new custom brokerage rule">
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="h-8.5 px-3 bg-[#2652C8] hover:bg-[#1F42A3] text-white text-xs font-semibold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Rule</span>
            </button>
          </UniversalTooltip>
        }
      />

      {isAdding && (
        <BrokerageFormModal 
          accounts={accounts}
          scripts={scripts}
          onClose={() => setIsAdding(false)} 
        />
      )}
    </div>
  );
}
