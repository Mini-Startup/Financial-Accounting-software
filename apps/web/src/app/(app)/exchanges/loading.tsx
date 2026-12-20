import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ExchangesLoading() {
  return (
    <div className="p-4 sm:p-5 animate-in fade-in duration-150">
      <TableSkeleton columns={4} rows={8} showToolbar={true} />
    </div>
  );
}
