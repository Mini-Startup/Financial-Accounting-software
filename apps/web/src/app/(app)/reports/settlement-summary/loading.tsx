import { SettlementSummarySkeleton } from '@/components/ui/Skeleton';

export default function SettlementSummaryLoading() {
  return (
    <div className="p-3">
      <SettlementSummarySkeleton rows={12} />
    </div>
  );
}
