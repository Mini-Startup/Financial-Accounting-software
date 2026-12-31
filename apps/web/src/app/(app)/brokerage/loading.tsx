import { TableSkeleton } from '@/components/ui/Skeleton';

export default function BrokerageLoading() {
  return <TableSkeleton columns={8} rows={10} />;
}
