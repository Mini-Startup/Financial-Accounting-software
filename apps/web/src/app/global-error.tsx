'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Fatal Global Layout Error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-[#F3F5F9] text-[#0F172A] min-h-screen flex items-center justify-center p-6 font-sans antialiased">
        <div
          role="alert"
          className="max-w-lg w-full bg-white rounded-[12px] border border-[#F5C2BE] p-8 text-center space-y-4"
        >
          <div className="w-10 h-10 rounded-[10px] bg-[#FDECEA] border border-[#F5C2BE] text-[#B42318] flex items-center justify-center mx-auto text-lg font-semibold">
            !
          </div>

          <div className="space-y-1">
            <h1 className="text-[16px] font-semibold text-[#0F172A]">System-level error</h1>
            <p className="text-[13px] text-[#475569] leading-relaxed">
              A critical error prevented the application layout from mounting.
            </p>
          </div>

          <div className="px-3 py-2 rounded-[8px] bg-[#FDECEA]/50 border border-[#F5C2BE] text-left text-[11px] font-mono text-[#B42318] max-h-24 overflow-auto break-words">
            {error.message || 'Fatal layout crash'}
          </div>

          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="h-9 px-3.5 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F3F5F9] text-[#0F172A] text-[13px] font-medium transition-colors cursor-pointer"
            >
              Reload app
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="h-9 px-4 rounded-[8px] bg-[#2358D5] hover:bg-[#1B46B0] text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              Retry layout
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
