import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ClientsLoading() {
  return <TableSkeleton columns={5} rows={10} />;
}
