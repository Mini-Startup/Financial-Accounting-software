'use client';

import { Alert } from '@/components/ui/Alert';

export function MarketLotFallbackAlert({ scripts }: { scripts?: string[] }) {
  if (!scripts || scripts.length === 0) return null;

  return (
    <Alert variant="danger" title="Market lot missing — defaulted to 1">
      Both trade market lot and script lot size were missing for{' '}
      <span className="font-mono font-semibold">{scripts.join(', ')}</span>. Calculations
      defaulted lot size to <span className="tabular-nums font-semibold">1</span>. Update the
      lot size in Script Master or on the respective trades.
    </Alert>
  );
}
