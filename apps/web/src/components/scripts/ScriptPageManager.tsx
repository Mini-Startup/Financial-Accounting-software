'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { ScriptDataTable } from './ScriptDataTable';
import { ScriptFormModal } from './ScriptFormModal';
import { useTopBar } from '@/context/TopBarContext';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ScriptPageManager({
  scripts,
  exchanges,
}: {
  scripts: any[];
  exchanges: any[];
}) {
  const searchParams = useSearchParams();
  const isAddParam = searchParams?.get('action') === 'add';
  const [isAdding, setIsAdding] = useState(isAddParam);
  const { setTopBar, resetTopBar } = useTopBar();

  const handleCloseAdd = () => {
    setIsAdding(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('action')) {
        url.searchParams.delete('action');
        const cleanUrl = url.pathname + (url.search ? url.search : '');
        window.history.pushState({}, '', cleanUrl);
      }
    }
  };

  useEffect(() => {
    if (isAddParam) {
      setIsAdding(true);
    }
  }, [isAddParam]);

  useEffect(() => {
    setTopBar({
      title: 'Scripts',
      description: 'Manage security symbols, market lot sizes, exchanges, and currencies.',
      actions: (
        <Button type="button" variant="primary" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" />
          <span>Add Script</span>
        </Button>
      ),
    });

    return () => resetTopBar();
  }, [setTopBar, resetTopBar]);

  return (
    <div className="w-full space-y-4">
      <ScriptDataTable scripts={scripts} exchanges={exchanges} />

      {isAdding && (
        <ScriptFormModal 
          exchanges={exchanges}
          scripts={scripts}
          onClose={handleCloseAdd} 
        />
      )}
    </div>
  );
}
