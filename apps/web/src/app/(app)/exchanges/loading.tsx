import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ExchangesLoading() {
  return <TableSkeleton columns={2} rows={10} />;
}
