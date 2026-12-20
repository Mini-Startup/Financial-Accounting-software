import { Skeleton } from '@/components/ui/Skeleton';

export default function FileImportRulesLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-4 rounded-[12px] border border-[#E2E8F0] bg-white space-y-2.5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-16 rounded-[6px]" />
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <div className="p-5 rounded-[12px] border border-[#E2E8F0] bg-white space-y-4">
        <Skeleton className="h-5 w-48" />
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Skeleton className="h-9 rounded-[8px]" />
              <Skeleton className="h-9 rounded-[8px]" />
              <Skeleton className="h-9 rounded-[8px]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
