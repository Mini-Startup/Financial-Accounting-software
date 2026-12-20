'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';

export interface TableColumnOption {
  key: string;
  label: string;
  isDefault?: boolean;
}

export interface ActiveTableRegistration {
  id: string;
  tableName: string;
  columns: TableColumnOption[];
  records?: any[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchColumn?: string;
  onSearchColumnChange?: (col: string) => void;
  selectedColumns?: string[];
  onSelectedColumnsChange?: (cols: string[]) => void;
  advancedConditions?: any[];
  onAdvancedConditionsChange?: (conditions: any[]) => void;
  searchMatchMode?: 'AND' | 'OR';
  onSearchMatchModeChange?: (mode: 'AND' | 'OR') => void;
  onSelectRow?: (row: any) => void;
  totalItems?: number;
  filteredItems?: number;
}

export type SearchPaletteMode = 'app' | 'table';

interface TableSearchContextType {
  // Modal visibility & mode
  isOpen: boolean;
  mode: SearchPaletteMode;
  openModal: (mode?: SearchPaletteMode) => void;
  closeModal: () => void;
  toggleModal: (mode?: SearchPaletteMode) => void;
  setMode: (mode: SearchPaletteMode) => void;

  // Custom Find-on-Page (Ctrl+F fallback for non-table pages)
  isPageFindOpen: boolean;
  openPageFind: () => void;
  closePageFind: () => void;
  togglePageFind: () => void;

  // Shared trigger ref for FLIP pill <-> Command Center morph animation
  searchTriggerRef: React.RefObject<HTMLButtonElement | null>;

  // Active table state
  activeTable: ActiveTableRegistration | null;
  registerTable: (table: ActiveTableRegistration) => () => void;
  updateActiveTable: (updates: Partial<ActiveTableRegistration>) => void;
}

const TableSearchContext = createContext<TableSearchContextType | null>(null);

export function TableSearchProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPageFindOpen, setIsPageFindOpen] = useState(false);
  const [mode, setMode] = useState<SearchPaletteMode>('app');
  const [activeTable, setActiveTable] = useState<ActiveTableRegistration | null>(null);
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openPageFind = useCallback(() => {
    setIsOpen(false);
    setIsPageFindOpen(true);
  }, []);

  const closePageFind = useCallback(() => {
    setIsPageFindOpen(false);
  }, []);

  const togglePageFind = useCallback(() => {
    setIsPageFindOpen((prev) => !prev);
  }, []);

  const openModal = useCallback((targetMode?: SearchPaletteMode) => {
    if (targetMode) {
      setMode(targetMode);
    } else if (activeTable) {
      setMode('table');
    } else {
      setMode('app');
    }
    setIsOpen(true);
  }, [activeTable]);

  const closeModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleModal = useCallback((targetMode?: SearchPaletteMode) => {
    setIsOpen((prev) => {
      if (!prev) {
        if (targetMode) setMode(targetMode);
        else if (activeTable) setMode('table');
        else setMode('app');
        return true;
      }
      // If already open and clicked same mode, close; if different mode, switch mode and stay open
      if (targetMode && targetMode !== mode) {
        setMode(targetMode);
        return true;
      }
      return false;
    });
  }, [mode, activeTable]);

  const registerTable = useCallback((table: ActiveTableRegistration) => {
    setActiveTable(table);
    return () => {
      setActiveTable((current) => (current?.id === table.id ? null : current));
    };
  }, []);

  const updateActiveTable = useCallback((updates: Partial<ActiveTableRegistration>) => {
    setActiveTable((prev) => (prev ? { ...prev, ...updates } : null));
  }, []);

  // Global Keyboard Listener for Ctrl+K, Ctrl+F, '/', Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.key) return;
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Check if user is typing in an active form control
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      const isInputFocused = Boolean(
        target &&
        (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable)
      );

      // Ctrl + K -> Open App-Wide Command Center
      if (isCtrlOrMeta && key === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setIsPageFindOpen(false);
        setIsOpen((prev) => {
          if (!prev) {
            setMode('app');
            return true;
          }
          if (mode === 'table') {
            setMode('app');
            return true;
          }
          return false;
        });
        return;
      }

      // Ctrl + F -> Keep custom Table Search when activeTable exists; Find-on-Page bar otherwise
      if (isCtrlOrMeta && key === 'f') {
        e.preventDefault();
        e.stopPropagation();
        if (!activeTable) {
          setIsOpen(false);
          setIsPageFindOpen(true);
          return;
        }
        setIsPageFindOpen(false);
        setIsOpen((prev) => {
          if (!prev) {
            setMode('table');
            return true;
          }
          if (mode === 'app') {
            setMode('table');
            return true;
          }
          return false;
        });
        return;
      }

      // Global '/' -> focus active table "Filter rows…" input (when not typing & no modal open)
      if (
        !isCtrlOrMeta &&
        !e.altKey &&
        !e.shiftKey &&
        e.key === '/' &&
        !isInputFocused &&
        !isOpen &&
        !isPageFindOpen &&
        !document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        const mainRoot = document.getElementById('main-content-scroll') || document;
        const filterInput = mainRoot.querySelector<HTMLInputElement>(
          'input[data-table-filter-input="true"], input[placeholder*="Filter rows"], input[placeholder*="Search table"], input[placeholder*="Search "]'
        );
        if (filterInput) {
          e.preventDefault();
          filterInput.focus();
          filterInput.select();
          window.dispatchEvent(new CustomEvent('fintrack-focus-table-filter'));
          return;
        }
        if (activeTable) {
          e.preventDefault();
          setMode('table');
          setIsOpen(true);
          return;
        }
      }

      // When modal is open:
      if (isOpen) {
        // Escape: Close modal
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, isPageFindOpen, mode, activeTable]);

  return (
    <TableSearchContext.Provider
      value={{
        isOpen,
        mode,
        openModal,
        closeModal,
        toggleModal,
        setMode,
        isPageFindOpen,
        openPageFind,
        closePageFind,
        togglePageFind,
        searchTriggerRef,
        activeTable,
        registerTable,
        updateActiveTable,
      }}
    >
      {children}
    </TableSearchContext.Provider>
  );
}

export function useTableSearch() {
  const context = useContext(TableSearchContext);
  if (!context) {
    throw new Error('useTableSearch must be used within a TableSearchProvider');
  }
  return context;
}
