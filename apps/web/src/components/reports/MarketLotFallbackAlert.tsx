'use client';

import { AlertCircle } from 'lucide-react';

export function MarketLotFallbackAlert({ scripts }: { scripts?: string[] }) {
  if (!scripts || scripts.length === 0) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs shadow-2xs"
    >
      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
      <div className="leading-relaxed">
        <span className="font-bold">Market Lot Missing — Taken as 1:</span>{' '}
        Both trade market lot and script lot size were missing for{' '}
        <span className="font-mono font-bold text-rose-900">{scripts.join(', ')}</span>.
        Calculations defaulted lot size to <span className="font-mono font-bold">1</span>. Please update the lot size in Script Master or on the respective trades.
      </div>
    </div>
  );
}
