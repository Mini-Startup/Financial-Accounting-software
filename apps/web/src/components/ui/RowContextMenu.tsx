'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Edit2, Trash2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface RowContextMenuState<T = any> {
  row: T;
  x: number;
  y: number;
}

export interface RowContextMenuProps<T = any> {
  state: RowContextMenuState<T> | null;
  onClose: () => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  editLabel?: string;
  deleteLabel?: string;
  editDisabled?: boolean;
  deleteDisabled?: boolean;
  disabledReason?: string;
}

/**
 * Single consistent right-click context menu shared across ALL FinTrack tables.
 * Displays Edit and Delete actions with identical styling on every page.
 */
export function RowContextMenu<T = any>({
  state,
  onClose,
  onEdit,
  onDelete,
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  editDisabled = false,
  deleteDisabled = false,
  disabledReason,
}: RowContextMenuProps<T>) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScroll = () => onClose();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [state, onClose]);

  if (!state || typeof document === 'undefined' || (!onEdit && !onDelete)) {
    return null;
  }

  const menuWidth = 168;
  const menuHeight = (onEdit ? 38 : 0) + (onDelete ? 38 : 0) + 12;
  const left = Math.max(8, Math.min(state.x, window.innerWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(state.y, window.innerHeight - menuHeight - 8));

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      data-portal="row-context-menu"
      style={{
        position: 'fixed',
        top,
        left,
        zIndex: 999999,
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      className="w-[168px] bg-white border border-slate-200 rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.16)] p-1.5 select-none"
    >
      {onEdit && (
        <button
          type="button"
          role="menuitem"
          disabled={editDisabled}
          title={editDisabled ? disabledReason : undefined}
          onClick={() => {
            if (editDisabled) return;
            const row = state.row;
            onClose();
            onEdit(row);
          }}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors',
            editDisabled
              ? 'text-slate-300 cursor-not-allowed'
              : 'text-slate-700 hover:bg-blue-50 hover:text-[#2652C8] cursor-pointer'
          )}
        >
          <Edit2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{editLabel}</span>
        </button>
      )}
      {onEdit && onDelete && <div className="my-1 border-t border-slate-100" />}
      {onDelete && (
        <button
          type="button"
          role="menuitem"
          disabled={deleteDisabled}
          title={deleteDisabled ? disabledReason : undefined}
          onClick={() => {
            if (deleteDisabled) return;
            const row = state.row;
            onClose();
            onDelete(row);
          }}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors',
            deleteDisabled
              ? 'text-slate-300 cursor-not-allowed'
              : 'text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer'
          )}
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{deleteLabel}</span>
        </button>
      )}
    </div>,
    document.body
  );
}
