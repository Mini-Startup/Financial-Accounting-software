import { TableSkeleton, PageHeaderSkeleton } from '@/components/ui/Skeleton';

export default function ClosingRatesLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-4 animate-in fade-in duration-150">
      <PageHeaderSkeleton titleWidth="w-40" />
      <TableSkeleton columns={6} rows={10} />
    </div>
  );
}
