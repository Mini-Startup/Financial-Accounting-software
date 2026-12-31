import { TableSkeleton } from '@/components/ui/Skeleton';

export default function ScriptsLoading() {
  return <TableSkeleton columns={6} rows={10} />;
}
