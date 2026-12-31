import { Skeleton } from '@/components/ui/Skeleton';

export default function ReportViewerLoading() {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Top Document Toolbar Skeleton */}
      <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-16 rounded-lg" />
          <Skeleton className="h-7 w-7 rounded-lg" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-28 rounded-lg" />
          <Skeleton className="h-7 w-28 rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-20 rounded-lg" />
          <Skeleton className="h-7 w-20 rounded-lg" />
        </div>
      </header>

      {/* Canvas Skeleton */}
      <div className="flex-1 flex overflow-hidden">
        <aside className="hidden lg:flex w-44 border-r border-slate-200 bg-white/70 p-3 flex-col gap-3 shrink-0">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="w-full aspect-[210/297] rounded-lg" />
          ))}
        </aside>
        <main className="flex-1 p-6 flex justify-center overflow-hidden">
          <div className="w-full max-w-[1123px] bg-white rounded-2xl border border-slate-200 shadow-md p-8 space-y-5 h-full">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-72" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-16 w-48 rounded-xl" />
            </div>
            <Skeleton className="h-8 w-full rounded-lg" />
            <div className="space-y-2.5">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                <Skeleton key={i} className="h-8 w-full rounded-md" />
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
