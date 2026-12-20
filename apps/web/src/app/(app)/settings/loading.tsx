import { Skeleton, TableSkeleton } from '@/components/ui/Skeleton';

export default function SettingsLoading() {
  return (
    <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
        <Skeleton className="h-9 w-36 rounded-[8px]" />
        <Skeleton className="h-9 w-36 rounded-[8px]" />
      </div>
      <TableSkeleton columns={5} rows={8} showToolbar={true} />
    </div>
  );
}
