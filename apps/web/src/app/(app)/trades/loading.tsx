import { Skeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function TradesLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      {/* Compact summary strip */}
      <div className="flex flex-wrap items-center gap-6 px-4 py-2.5 rounded-[10px] border border-[#E2E8F0] bg-white">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>

      {/* Toolbar + 8-column Trades table (NO KPI cards) */}
      <TableSkeleton columns={8} rows={12} showToolbar={true} />
    </div>
  );
}
