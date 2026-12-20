'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useDebouncedAction } from '@/hooks/useDebouncedAction';
import { UniversalTooltip } from './UniversalTooltip';

const buttonVariants = cva(
  [
    'relative inline-flex items-center justify-center whitespace-nowrap select-none cursor-pointer',
    'rounded-[8px] border font-medium transition-colors duration-150 ease-out',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2358D5]/30 focus-visible:ring-offset-1',
    'active:scale-[0.98]',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:transform-none',
  ].join(' '),
  {
    variants: {
      variant: {
        primary:
          'bg-[#2358D5] hover:bg-[#1B46B0] active:bg-[#173B96] text-white border-transparent',
        default:
          'bg-[#2358D5] hover:bg-[#1B46B0] active:bg-[#173B96] text-white border-transparent',
        secondary:
          'bg-white hover:bg-[#F8FAFC] active:bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1]',
        outline:
          'bg-white hover:bg-[#F8FAFC] active:bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1]',
        ghost:
          'bg-transparent hover:bg-[#F1F5F9] active:bg-[#E2E8F0] text-[#475569] hover:text-[#0F172A] border-transparent',
        danger:
          'bg-[#B42318] hover:bg-[#912018] active:bg-[#7A271A] text-white border-transparent',
        destructive:
          'bg-[#B42318] hover:bg-[#912018] active:bg-[#7A271A] text-white border-transparent',
        'subtle-danger':
          'bg-[#FDECEA] hover:bg-[#FADCD9] active:bg-[#F5C6C2] text-[#B42318] border-[#F5C2BE]',
        success:
          'bg-[#067647] hover:bg-[#05603A] active:bg-[#054F31] text-white border-transparent',
        icon:
          'bg-transparent hover:bg-[#F1F5F9] active:bg-[#E2E8F0] text-[#475569] hover:text-[#0F172A] border-transparent',
        link:
          'bg-transparent border-transparent text-[#2358D5] hover:text-[#1B46B0] hover:underline underline-offset-4 px-0 h-auto',
      },
      size: {
        sm: 'h-[28px] px-2.5 text-[12px] gap-1.5',
        md: 'h-[36px] px-3.5 text-[13px] gap-1.5',
        default: 'h-[36px] px-3.5 text-[13px] gap-1.5',
        lg: 'h-[40px] px-4 text-[14px] gap-2',
        icon: 'h-[36px] w-[36px] p-0',
        'icon-sm': 'h-[28px] w-[28px] p-0',
        'icon-lg': 'h-[40px] w-[40px] p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
  loading?: boolean;
  loadingText?: string;
  debounceMs?: number;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  /** Shows a tooltip explaining why the button is disabled (preserves hover even when disabled). */
  disabledReason?: string;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      isLoading = false,
      loading,
      loadingText,
      debounceMs = 400,
      icon,
      iconRight,
      disabledReason,
      tooltipSide = 'top',
      disabled,
      onClick,
      type = 'button',
      children,
      ...props
    },
    ref
  ) => {
    const [debouncedClick, isActionPending] = useDebouncedAction(
      async (e: React.MouseEvent<HTMLButtonElement>) => {
        if (onClick) {
          await onClick(e);
        }
      },
      debounceMs
    );

    const isBusy = isLoading || loading || isActionPending;
    const isDisabled = disabled || isBusy;

    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    const content = (
      <>
        <span
          className={cn(
            'inline-flex items-center justify-center gap-1.5',
            isBusy && 'invisible'
          )}
        >
          {icon && <span className="shrink-0 inline-flex">{icon}</span>}
          {children}
          {iconRight && <span className="shrink-0 inline-flex">{iconRight}</span>}
        </span>
        {isBusy && (
          <span
            aria-hidden="true"
            className="absolute inset-0 inline-flex items-center justify-center gap-1.5"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            {loadingText && <span className="truncate">{loadingText}</span>}
          </span>
        )}
      </>
    );

    const buttonEl = (
      <button
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={isDisabled}
        aria-busy={isBusy || undefined}
        onClick={onClick ? debouncedClick : undefined}
        {...props}
      >
        {content}
      </button>
    );

    if (disabled && disabledReason) {
      return (
        <UniversalTooltip content={disabledReason} side={tooltipSide}>
          <span className="inline-flex cursor-not-allowed">{buttonEl}</span>
        </UniversalTooltip>
      );
    }

    return buttonEl;
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
