import { StatCardsSkeleton, TableSkeleton, PageHeaderSkeleton } from '@/components/ui/Skeleton';

export default function SettlementSummaryLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-6 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-56" />
      <StatCardsSkeleton count={4} />
      <TableSkeleton columns={8} rows={8} />
    </div>
  );
}
