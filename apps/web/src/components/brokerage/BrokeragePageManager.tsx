'use client';

import { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { BrokerageDataTable } from './BrokerageDataTable';
import { BrokerageFormModal } from './BrokerageFormModal';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Button } from '@/components/ui/button';
import { useTopBar } from '@/context/TopBarContext';

export function BrokeragePageManager({
  initialBrokerages,
  accounts,
  scripts,
}: {
  initialBrokerages: any[];
  exchanges?: any[];
  accounts: any[];
  scripts: any[];
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [filterAppliesTo, setFilterAppliesTo] = useState<'ALL' | 'CLIENT' | 'BROKER'>('ALL');
  const { setTopBar, resetTopBar } = useTopBar();

  useEffect(() => {
    setTopBar({
      title: 'Brokerage Rules',
      description: 'Configure per-quantity brokerage tariff rules for clients and brokers.',
      actions: (
        <Button type="button" variant="primary" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" />
          <span>Add Rule</span>
        </Button>
      ),
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  const filteredBrokerages = initialBrokerages.filter((b) => {
    if (filterAppliesTo !== 'ALL' && b.appliesTo !== filterAppliesTo) return false;
    return true;
  });

  const clientCount = initialBrokerages.filter((b) => b.appliesTo === 'CLIENT').length;
  const brokerCount = initialBrokerages.filter((b) => b.appliesTo === 'BROKER').length;

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl
          size="sm"
          value={filterAppliesTo}
          onChange={(val) => setFilterAppliesTo(val)}
          options={[
            { value: 'ALL', label: 'All rules', count: initialBrokerages.length },
            { value: 'CLIENT', label: 'Clients', count: clientCount },
            { value: 'BROKER', label: 'Brokers', count: brokerCount },
          ]}
        />
        <div className="text-[12px] text-[#64748B] tabular-nums">
          {filteredBrokerages.length} rule{filteredBrokerages.length === 1 ? '' : 's'}
        </div>
      </div>

      <BrokerageDataTable
        brokerages={filteredBrokerages}
        accounts={accounts}
        scripts={scripts}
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
