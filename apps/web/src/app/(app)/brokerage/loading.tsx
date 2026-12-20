import { TableSkeleton } from '@/components/ui/Skeleton';

export default function BrokerageLoading() {
  return (
    <div className="p-4 sm:p-5 animate-in fade-in duration-150">
      <TableSkeleton columns={9} rows={10} showToolbar={true} />
    </div>
  );
}
