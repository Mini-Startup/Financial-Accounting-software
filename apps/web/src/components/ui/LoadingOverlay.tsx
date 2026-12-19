'use client';

import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export function LoadingOverlay({
  message = 'Loading...',
  description,
  fullScreen = false,
  className,
}: {
  message?: string;
  description?: string;
  fullScreen?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center bg-white/80 backdrop-blur-xs z-40 p-6 rounded-xl transition-opacity duration-200 animate-in fade-in',
        fullScreen ? 'fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-sm' : 'absolute inset-0',
        className
      )}
    >
      <div className="bg-white px-6 py-5 rounded-2xl shadow-xl border border-slate-200/80 flex flex-col items-center text-center max-w-xs animate-in fade-in zoom-in-95 duration-200">
        <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-3">
          <Loader2 className="w-6 h-6 text-[#2652C8] animate-spin stroke-[2.25]" />
        </div>
        <p className="text-sm font-bold text-slate-900 font-display">{message}</p>
        {description && (
          <p className="text-xs text-slate-500 mt-1 font-medium leading-relaxed">{description}</p>
        )}
      </div>
    </div>
  );
}
