'use client';

import { useState, useEffect } from 'react';
import { ExchangeDataTable } from './ExchangeDataTable';
import { ExchangeFormModal } from './ExchangeFormModal';
import { useTopBar } from '@/context/TopBarContext';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ExchangePageManager({ initialExchanges }: { initialExchanges: any[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const { setTopBar, resetTopBar } = useTopBar();

  useEffect(() => {
    setTopBar({
      title: 'Exchanges',
      description: 'Manage trading exchange codes and display names.',
      actions: (
        <Button type="button" variant="primary" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" />
          <span>Add Exchange</span>
        </Button>
      ),
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  return (
    <div className="w-full space-y-4">
      <ExchangeDataTable exchanges={initialExchanges} />

      {isAdding && (
        <ExchangeFormModal 
          onClose={() => setIsAdding(false)} 
        />
      )}
    </div>
  );
}
