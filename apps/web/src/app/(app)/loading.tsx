import { FullPageSkeleton } from '@/components/ui/Skeleton';

export default function AppRouteLoading() {
  return (
    <div className="p-4 sm:p-6 space-y-5 animate-in fade-in duration-150">
      <FullPageSkeleton showStats={true} columns={6} rows={8} />
    </div>
  );
}
