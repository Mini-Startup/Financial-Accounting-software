'use client';

import React, { forwardRef } from 'react';
import { Button, type ButtonProps } from './button';

export interface ActionButtonProps
  extends Omit<ButtonProps, 'variant' | 'size'> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'danger'
    | 'subtle-danger'
    | 'success'
    | 'ghost'
    | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

/**
 * Backward-compatible wrapper delegating directly to the canonical `Button` primitive.
 */
export const ActionButton = forwardRef<HTMLButtonElement, ActionButtonProps>(
  ({ variant = 'primary', size = 'md', ...props }, ref) => {
    return <Button ref={ref} variant={variant} size={size} {...props} />;
  }
);

ActionButton.displayName = 'ActionButton';
