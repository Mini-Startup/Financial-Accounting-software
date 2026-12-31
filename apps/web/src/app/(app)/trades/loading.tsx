import { TableSkeleton } from '@/components/ui/Skeleton';

export default function TradesLoading() {
  return <TableSkeleton columns={10} rows={12} />;
}
