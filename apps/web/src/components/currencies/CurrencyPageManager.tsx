'use client';

import { useState, useEffect } from 'react';
import { CurrencyDataTable } from './CurrencyDataTable';
import { CurrencyFormModal } from './CurrencyFormModal';
import { useTopBar } from '@/context/TopBarContext';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CurrencyPageManager({ initialCurrencies }: { initialCurrencies: any[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const { setTopBar, resetTopBar } = useTopBar();

  useEffect(() => {
    setTopBar({
      title: 'Currencies',
      description: 'Manage ISO currency codes, symbols, and active status.',
      actions: (
        <Button type="button" variant="primary" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" />
          <span>Add Currency</span>
        </Button>
      ),
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  return (
    <div className="w-full space-y-4">
      <CurrencyDataTable currencies={initialCurrencies} />

      {isAdding && (
        <CurrencyFormModal 
          onClose={() => setIsAdding(false)} 
        />
      )}
    </div>
  );
}
