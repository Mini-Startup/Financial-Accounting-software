import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  [
    'inline-flex items-center justify-center gap-1.5 h-[22px] px-2',
    'rounded-[6px] border text-[11px] font-semibold leading-none whitespace-nowrap select-none',
  ].join(' '),
  {
    variants: {
      variant: {
        default: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
        neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
        success: 'bg-[#E8F6EE] text-[#067647] border-[#C5E8D5]',
        warning: 'bg-[#FEF3E2] text-[#93370D] border-[#F8DFB8]',
        danger: 'bg-[#FDECEA] text-[#B42318] border-[#F5C2BE]',
        error: 'bg-[#FDECEA] text-[#B42318] border-[#F5C2BE]',
        destructive: 'bg-[#FDECEA] text-[#B42318] border-[#F5C2BE]',
        info: 'bg-[#EAF1FE] text-[#1849A9] border-[#C8DCFC]',
        buy: 'bg-[#E8F6EE] text-[#067647] border-[#C5E8D5]',
        sell: 'bg-[#FDECEA] text-[#B42318] border-[#F5C2BE]',
        /** Categorical badge for trade/entity classification — never warning yellow */
        category: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
        /** Trade flag badge (BF / CF) — soft indigo, never amber/yellow */
        flag: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
      },
      dot: {
        true: '',
        false: '',
      },
      uppercase: {
        true: 'uppercase tracking-[0.03em]',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      dot: false,
      uppercase: false,
    },
  }
);

const dotColors: Record<string, string> = {
  default: 'bg-[#64748B]',
  neutral: 'bg-[#64748B]',
  success: 'bg-[#067647]',
  warning: 'bg-[#93370D]',
  danger: 'bg-[#B42318]',
  error: 'bg-[#B42318]',
  destructive: 'bg-[#B42318]',
  info: 'bg-[#1849A9]',
  buy: 'bg-[#067647]',
  sell: 'bg-[#B42318]',
  category: 'bg-[#475569]',
  flag: 'bg-[#3730A3]',
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, dot, uppercase, children, ...props }: BadgeProps) {
  const dotColor = dotColors[variant || 'neutral'] || dotColors.neutral;
  return (
    <span className={cn(badgeVariants({ variant, dot, uppercase }), className)} {...props}>
      {dot && (
        <span
          aria-hidden="true"
          className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColor)}
        />
      )}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
