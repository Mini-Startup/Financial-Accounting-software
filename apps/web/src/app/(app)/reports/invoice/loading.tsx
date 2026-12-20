import { Skeleton, StatCardsSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function InvoiceReportLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      {/* Parameter bar */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-[12px] border border-[#E2E8F0] bg-white">
        <Skeleton className="h-9 w-44 rounded-[8px]" />
        <Skeleton className="h-9 w-44 rounded-[8px]" />
        <Skeleton className="h-9 w-40 rounded-[8px]" />
        <Skeleton className="h-9 w-28 rounded-[8px] ml-auto" />
      </div>
      <StatCardsSkeleton count={4} />
      <TableSkeleton columns={8} rows={10} showToolbar={false} />
    </div>
  );
}
