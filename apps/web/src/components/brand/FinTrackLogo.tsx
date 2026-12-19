import React from 'react';
import { cn } from '@/utils/cn';

interface FinTrackLogoProps {
  variant?: 'mark' | 'lockup';
  theme?: 'light' | 'dark';
  size?: number;
  className?: string;
}

export function FinTrackLogo({
  variant = 'mark',
  theme = 'dark',
  size = 28,
  className,
}: FinTrackLogoProps) {
  const src =
    theme === 'dark'
      ? '/brand/fintrack-logo-light.png'
      : '/brand/fintrack-logo-mark.png';

  const mark = (
    <img
      src={src}
      alt="FinTrack"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={cn(
        'rounded-lg object-cover shrink-0 select-none shadow-sm',
        theme === 'dark' ? 'ring-1 ring-white/20' : 'ring-1 ring-slate-200/80'
      )}
    />
  );

  if (variant === 'mark') {
    return <span className={cn('inline-flex items-center shrink-0', className)}>{mark}</span>;
  }

  return (
    <span className={cn('inline-flex items-center gap-2.5 shrink-0 select-none', className)}>
      {mark}
      <span
        className={cn(
          'font-display font-bold tracking-[-0.03em] leading-none whitespace-nowrap',
          size >= 40 ? 'text-2xl' : size >= 36 ? 'text-[22px]' : size >= 32 ? 'text-[19px]' : 'text-[17px]',
          theme === 'dark' ? 'text-white' : 'text-[#0A1B4D]'
        )}
      >
        <span>Fin</span>
        <span className={theme === 'dark' ? 'text-blue-200' : 'text-[#2652C8]'}>Track</span>
      </span>
    </span>
  );
}
