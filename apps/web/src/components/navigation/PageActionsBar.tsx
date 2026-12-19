'use client';

import React from 'react';
import { useTopBar } from '@/context/TopBarContext';

export function PageActionsBar() {
  const { config } = useTopBar();

  if (!config.actions) return null;

  return (
    <div
      id="fintrack-page-actions-bar"
      className="sticky top-0 z-20 px-3.5 sm:px-4 py-2 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0"
    >
      <div className="text-xs text-slate-500 font-medium truncate min-w-0">
        {config.description || ''}
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
        {config.actions}
      </div>
    </div>
  );
}
