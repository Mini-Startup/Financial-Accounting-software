'use client';

import * as React from 'react';
import { AlertTriangle, Trash2, Info, CheckCircle2, ShieldAlert } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useDebouncedAction } from '@/hooks/useDebouncedAction';
import { Modal } from './Modal';
import { Button } from './button';
import { Input } from './input';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string | React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info' | 'success' | 'security';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  /** Optional typed confirmation phrase required before Confirm activates */
  requireTypedText?: string;
  typedTextPlaceholder?: string;
}

const variantConfig = {
  danger: {
    icon: Trash2,
    iconWrap: 'bg-[#FDECEA] text-[#B42318] border-[#F5C2BE]',
    confirmVariant: 'danger' as const,
  },
  warning: {
    icon: AlertTriangle,
    iconWrap: 'bg-[#FEF3E2] text-[#93370D] border-[#F8DFB8]',
    confirmVariant: 'primary' as const,
  },
  info: {
    icon: Info,
    iconWrap: 'bg-[#EAF1FE] text-[#1849A9] border-[#C8DCFC]',
    confirmVariant: 'primary' as const,
  },
  success: {
    icon: CheckCircle2,
    iconWrap: 'bg-[#E8F6EE] text-[#067647] border-[#C5E8D5]',
    confirmVariant: 'success' as const,
  },
  security: {
    icon: ShieldAlert,
    iconWrap: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    confirmVariant: 'danger' as const,
  },
};

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
  isLoading = false,
  requireTypedText,
  typedTextPlaceholder,
}: ConfirmDialogProps) {
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const [typedValue, setTypedValue] = React.useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setTypedValue('');
    }
  }, [isOpen]);

  const config = variantConfig[variant] || variantConfig.danger;
  const IconComponent = config.icon;

  const [debouncedConfirm, isConfirming] = useDebouncedAction(async () => {
    await onConfirm();
  }, 400);

  const isBusy = isLoading || isConfirming;
  const typedMatches =
    !requireTypedText ||
    typedValue.trim().toLowerCase() === requireTypedText.trim().toLowerCase();
  const canConfirm = !isBusy && typedMatches;

  const handleConfirmClick = () => {
    if (!canConfirm) return;
    debouncedConfirm();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      size="sm"
      preventClose={isBusy}
      initialFocusRef={cancelRef}
      onSubmit={canConfirm ? handleConfirmClick : undefined}
      icon={
        <div
          className={cn(
            'w-9 h-9 rounded-[8px] border flex items-center justify-center',
            config.iconWrap
          )}
        >
          <IconComponent className="w-4 h-4 stroke-[2]" />
        </div>
      }
      title={title}
      footer={
        <>
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={onCancel}
            disabled={isBusy}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={config.confirmVariant}
            onClick={handleConfirmClick}
            disabled={!canConfirm}
            isLoading={isBusy}
            loadingText="Processing…"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[13px] text-[#475569] leading-relaxed text-left">
        {message}
      </div>

      {requireTypedText && (
        <div className="mt-4 space-y-1.5 text-left">
          <label className="block text-[12px] font-medium text-[#475569]">
            Type <span className="font-mono font-semibold text-[#0F172A]">{requireTypedText}</span> to confirm
          </label>
          <Input
            value={typedValue}
            onChange={(e) => setTypedValue(e.target.value)}
            placeholder={typedTextPlaceholder || requireTypedText}
            disabled={isBusy}
            mono
            autoComplete="off"
          />
        </div>
      )}
    </Modal>
  );
}
