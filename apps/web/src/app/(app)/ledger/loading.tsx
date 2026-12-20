import { Skeleton, StatCardsSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function LedgerLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      <StatCardsSkeleton count={4} />
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-[12px] border border-[#E2E8F0] bg-white">
        <Skeleton className="h-9 w-56 rounded-[8px]" />
        <Skeleton className="h-9 w-44 rounded-[8px]" />
        <Skeleton className="h-9 w-48 rounded-[8px]" />
        <Skeleton className="h-9 w-24 rounded-[8px] ml-auto" />
      </div>
      <TableSkeleton columns={7} rows={10} showToolbar={false} />
    </div>
  );
}
