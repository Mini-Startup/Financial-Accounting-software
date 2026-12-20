import { Skeleton, StatCardsSkeleton } from '@/components/ui/Skeleton';

export default function AppDashboardLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-5 animate-in fade-in duration-150">
      {/* 4 KPI cards matching Dashboard overview */}
      <StatCardsSkeleton count={4} />

      {/* Main content grid: wide chart/leaderboard + side list */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 rounded-[12px] border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-7 w-24 rounded-[8px]" />
          </div>
          <div className="space-y-3 pt-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-3.5 w-28 shrink-0" />
                <Skeleton className="h-3.5 flex-1 rounded-[4px]" />
                <Skeleton className="h-3.5 w-20 shrink-0" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
