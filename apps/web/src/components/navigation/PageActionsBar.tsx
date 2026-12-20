'use client';

import React from 'react';
import { useTopBar } from '@/context/TopBarContext';

export function PageActionsBar() {
  const { config } = useTopBar();

  if (!config.actions) return null;

  return (
    <div
      id="fintrack-page-actions-bar"
      className="sticky top-0 z-20 px-4 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0"
    >
      <div className="text-[12.5px] text-[#64748B] font-medium truncate min-w-0">
        {config.description || ''}
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
        {config.actions}
      </div>
    </div>
  );
}
