import { TableSkeleton } from '@/components/ui/Skeleton';

export default function RootLoading() {
  return (
    <div className="p-4 sm:p-6 animate-in fade-in duration-150">
      <TableSkeleton columns={7} rows={10} />
    </div>
  );
}
