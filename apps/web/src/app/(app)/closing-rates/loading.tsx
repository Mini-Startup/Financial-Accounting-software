import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ClosingRatesLoading() {
  return (
    <div className="p-4 sm:p-5 animate-in fade-in duration-150">
      <TableSkeleton columns={7} rows={12} showToolbar={true} />
    </div>
  );
}
