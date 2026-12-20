'use client';

import { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/cn';
import { Plus, ChevronDown, Check, X, Loader2 } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface StickyTopOption {
  value: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export interface UniversalDropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (newValue: string) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  variant?: 'default' | 'seamless';
  searchable?: boolean;
  disabled?: boolean;
  loading?: boolean;
  clearable?: boolean;
  prefix?: React.ReactNode;
  stickyTopOption?: StickyTopOption;
  onAddClick?: () => void;
  addLabel?: string;
  preserveOrder?: boolean;
  id?: string;
  title?: string;
}

interface Coords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxWidth: number;
  openUpward: boolean;
}

function DropdownOptionText({
  text,
  active,
  className,
}: {
  text: string;
  active: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const animRef = useRef<Animation | null>(null);

  useEffect(() => {
    if (animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }
    if (!active) return;

    const timer = window.setTimeout(() => {
      const container = containerRef.current;
      const span = textRef.current;
      if (!container || !span) return;
      const overflow = span.scrollWidth - container.clientWidth;
      if (overflow <= 4 || typeof span.animate !== 'function') return;

      const duration = Math.min(2800, Math.max(1400, overflow * 18));
      animRef.current = span.animate(
        [
          { transform: 'translateX(0px)' },
          { transform: `translateX(-${overflow}px)`, offset: 0.45 },
          { transform: `translateX(-${overflow}px)`, offset: 0.78 },
          { transform: 'translateX(0px)' },
        ],
        {
          duration,
          easing: 'ease-in-out',
          iterations: 1,
        }
      );
    }, 180);

    return () => {
      window.clearTimeout(timer);
      if (animRef.current) {
        animRef.current.cancel();
        animRef.current = null;
      }
    };
  }, [active, text]);

  return (
    <div ref={containerRef} className="overflow-hidden whitespace-nowrap w-full">
      <span ref={textRef} className={cn('inline-block', className)}>
        {text}
      </span>
    </div>
  );
}

export function UniversalDropdown({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  className,
  triggerClassName,
  variant = 'default',
  searchable = true,
  disabled = false,
  loading = false,
  clearable = false,
  prefix,
  stickyTopOption,
  onAddClick,
  addLabel = 'Add New',
  preserveOrder = false,
  id,
  title,
}: UniversalDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<Coords | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setInputValue(selectedOption ? selectedOption.label : '');
    setSearchQuery('');
  }

  // Sort & rank options: exact/prefix matches first when searching, clean alphabetical order by default
  const filteredOptions = (() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) {
      if (preserveOrder) return options;
      return [...options].sort((a, b) => {
        if (a.value === '' && b.value !== '') return -1;
        if (b.value === '' && a.value !== '') return 1;
        return a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true });
      });
    }

    const scoreOption = (opt: DropdownOption): number => {
      const lbl = opt.label.toLowerCase().trim();
      const sub = (opt.sublabel || '').toLowerCase().trim();
      const codePart = lbl.includes(' - ') ? lbl.split(' - ')[0].trim() : lbl;
      const namePart = lbl.includes(' - ') ? lbl.split(' - ').slice(1).join(' - ').trim() : lbl;
      const parenCodes = Array.from(lbl.matchAll(/\(([^)]+)\)/g)).map((m) => m[1].trim().toLowerCase());
      const parenFreeName = namePart.replace(/\([^)]*\)/g, '').trim();

      if (
        parenCodes.includes(q) ||
        codePart === q ||
        namePart === q ||
        parenFreeName === q ||
        lbl === q ||
        sub === q
      ) {
        return 0;
      }
      if (
        parenCodes.some((c) => c.startsWith(q)) ||
        codePart.startsWith(q) ||
        namePart.startsWith(q) ||
        parenFreeName.startsWith(q) ||
        lbl.startsWith(q) ||
        sub.startsWith(q)
      ) {
        return 1;
      }
      const words = `${lbl} ${sub}`.split(/[\s\-_()/]+/).filter(Boolean);
      if (words.some((w) => w.startsWith(q))) {
        return 2;
      }
      return 3;
    };

    return options
      .filter((opt) => {
        return (
          opt.label.toLowerCase().includes(q) ||
          (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
          opt.value.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff = scoreOption(a) - scoreOption(b);
        if (diff !== 0) return diff;
        return a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true });
      });
  })();

  // Automatically scroll highlighted option into view
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const el = listRef.current.children[highlightedIndex] as HTMLElement;
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex]);

  // Calculate coordinates with space collision detection (flip upward if close to bottom)
  const calculateCoords = useCallback((): Coords | null => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();

    const menuEstimatedHeight = 240;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < menuEstimatedHeight && spaceAbove > spaceBelow;

    const minWidth = Math.max(rect.width, 140);
    const maxWidth = Math.max(minWidth, Math.min(440, window.innerWidth - 24));
    let left = rect.left;
    if (left + minWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - minWidth - 12);
    }
    if (left < 12) {
      left = 12;
    }

    if (openUpward) {
      return {
        bottom: window.innerHeight - rect.top + 4,
        left,
        width: minWidth,
        maxWidth,
        openUpward: true,
      };
    }

    return {
      top: rect.bottom + 4,
      left,
      width: minWidth,
      maxWidth,
      openUpward: false,
    };
  }, []);

  const updateCoords = useCallback(() => {
    const newCoords = calculateCoords();
    if (newCoords) {
      setCoords(newCoords);
    }
  }, [calculateCoords]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setSearchQuery('');
    setInputValue(selectedOption ? selectedOption.label : '');
    setHighlightedIndex(-1);
  }, [selectedOption]);

  const openDropdown = () => {
    if (disabled) return;
    const initialCoords = calculateCoords();
    if (initialCoords) {
      setCoords(initialCoords);
    }
    setIsOpen(true);
    // User requirement: When dropdown is opened, clear the text written in the input and auto-focus
    setInputValue('');
    setSearchQuery('');
    
    // Highlight currently selected option index or default to 0
    const currentIdx = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);

    // Auto-focus immediately so user can type or use arrow keys
    setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (isOpen) {
      closeDropdown();
    } else {
      openDropdown();
    }
  };

  // Re-calculate coords on scroll or window resize
  useLayoutEffect(() => {
    if (isOpen) {
      const handleScrollResize = () => updateCoords();
      window.addEventListener('resize', handleScrollResize);
      window.addEventListener('scroll', handleScrollResize, true);
      return () => {
        window.removeEventListener('resize', handleScrollResize);
        window.removeEventListener('scroll', handleScrollResize, true);
      };
    }
  }, [isOpen, updateCoords]);

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        closeDropdown();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, closeDropdown]);

  const handleSelect = (val: string) => {
    onChange(val);
    const chosen = options.find((o) => o.value === val);
    setInputValue(chosen ? chosen.label : '');
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filteredOptions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex].value);
      } else if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[0].value);
      } else {
        closeDropdown();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown();
    } else if (e.key === 'Tab') {
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex].value);
      } else if (searchQuery.trim() && filteredOptions.length > 0) {
        handleSelect(filteredOptions[0].value);
      } else {
        closeDropdown();
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn('relative w-full', disabled && 'opacity-60 cursor-not-allowed', className)}
      title={title}
    >
      <div
        className={cn(
          'w-full h-[36px] min-w-[140px] px-2.5 rounded-[8px] text-[13px] text-[#0F172A]',
          'flex items-center justify-between gap-1.5 transition-colors duration-150 select-none',
          searchable ? 'cursor-text' : 'cursor-pointer',
          variant === 'seamless'
            ? cn(
                'border border-transparent bg-[#F8FAFC] hover:bg-[#F1F5F9] hover:border-[#CBD5E1]',
                isOpen && 'border-[#2358D5] ring-2 ring-[#2358D5]/25 bg-white'
              )
            : cn(
                'bg-white border border-[#CBD5E1]',
                isOpen && 'border-[#2358D5] ring-2 ring-[#2358D5]/25',
                !disabled && 'hover:border-[#94A3B8]'
              ),
          triggerClassName
        )}
        onClick={() => {
          if (disabled) return;
          if (!searchable) {
            handleToggle();
          } else {
            if (!isOpen) {
              openDropdown();
            } else {
              inputRef.current?.focus();
            }
          }
        }}
      >
        {/* Optional Prefix */}
        {prefix !== undefined && (
          <span className="text-[12px] text-[#64748B] shrink-0 inline-flex items-center select-none">
            {prefix}
          </span>
        )}

        {/* Main Typable Search / Display Input or static label */}
        {loading ? (
          <div className="flex items-center gap-2 text-slate-400 select-none truncate">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
            <span className="truncate">Loading options...</span>
          </div>
        ) : searchable ? (
          <input
            ref={inputRef}
            id={id}
            type="text"
            disabled={disabled}
            value={isOpen ? inputValue : selectedOption ? selectedOption.label : ''}
            placeholder={selectedOption ? selectedOption.label : placeholder}
            onChange={(e) => {
              setInputValue(e.target.value);
              setSearchQuery(e.target.value);
              setHighlightedIndex(0);
              if (!isOpen) {
                openDropdown();
              }
            }}
            onFocus={() => {
              if (!isOpen) {
                openDropdown();
              }
            }}
            onKeyDown={handleKeyDown}
            className="w-full h-full bg-transparent text-xs text-charcoal placeholder:text-fog outline-none cursor-text truncate"
          />
        ) : (
          <span className="w-full text-xs text-charcoal truncate select-none">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        )}

        {/* Right side controls: Clear (X) & Chevron Toggle */}
        <div className="flex items-center gap-1 shrink-0 text-slate">
          {clearable && selectedOption && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setInputValue('');
                setSearchQuery('');
                closeDropdown();
              }}
              className="p-1 hover:text-negative transition-colors rounded cursor-pointer"
              title="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              handleToggle();
            }}
            className="p-1 hover:text-charcoal transition-colors rounded cursor-pointer"
            title={isOpen ? 'Close' : 'Open'}
          >
            <ChevronDown
              className={cn(
                'w-4 h-4 transition-transform duration-200',
                isOpen ? 'rotate-180 text-[#2358D5]' : 'text-[#64748B]'
              )}
            />
          </button>
        </div>
      </div>

      {/* Floating Dropdown Menu Portal */}
      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            data-portal="dropdown"
            data-universal-dropdown="true"
            onMouseDown={(e) => {
              // Prevent mousedown from bubbling to parent backdrop / outside click listeners
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            style={{
              position: 'fixed',
              ...(coords.openUpward
                ? { bottom: `${coords.bottom}px` }
                : { top: `${coords.top}px` }),
              left: `${coords.left}px`,
              minWidth: `${coords.width}px`,
              maxWidth: `${coords.maxWidth}px`,
              width: 'max-content',
              zIndex: 999999,
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden flex flex-col max-h-60 duration-100"
          >
            {/* Sticky Top Option (e.g. Custom Date...) */}
            {stickyTopOption && (
              <div
                onClick={() => {
                  closeDropdown();
                  if (stickyTopOption.onClick) {
                    stickyTopOption.onClick();
                  } else {
                    onChange(stickyTopOption.value);
                  }
                }}
                className="px-3 py-2 text-xs flex items-center justify-between cursor-pointer select-none bg-slate-50/90 hover:bg-blue-50/90 text-blue-700 font-semibold border-b border-slate-200 transition-colors shrink-0"
              >
                <div className="flex items-center gap-2 truncate">
                  {stickyTopOption.icon}
                  <span className="truncate">{stickyTopOption.label}</span>
                </div>
                {stickyTopOption.sublabel && (
                  <span className="text-[10px] text-slate-400 font-normal">
                    {stickyTopOption.sublabel}
                  </span>
                )}
              </div>
            )}

            {/* Options List */}
            <div ref={listRef} className="overflow-y-auto flex-1 divide-y divide-slate-100">
              {loading ? (
                <div className="p-4 flex items-center justify-center gap-2 text-xs text-slate-500 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Loading options...</span>
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400 italic">
                  No matching options found
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <div
                      key={opt.value}
                      onClick={() => handleSelect(opt.value)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={cn(
                        'px-3 py-2 text-xs flex items-center justify-between cursor-pointer select-none transition-colors',
                        isSelected && 'bg-[#EAF0FD] text-[#2358D5] font-semibold',
                        !isSelected && isHighlighted && 'bg-[#F1F5F9] text-[#0F172A]',
                        !isSelected && !isHighlighted && 'text-[#334155] hover:bg-[#F8FAFC]'
                      )}
                    >
                      <div className="flex flex-col min-w-0 flex-1 mr-2">
                        <DropdownOptionText text={opt.label} active={isHighlighted} />
                        {opt.sublabel && (
                          <DropdownOptionText
                            text={opt.sublabel}
                            active={isHighlighted}
                            className="text-[10px] text-slate-400"
                          />
                        )}
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#2358D5] shrink-0 stroke-[2.5]" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Add New Button Footer */}
            {onAddClick && (
              <div className="border-t border-slate-200 p-1.5 bg-slate-50 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    closeDropdown();
                    onAddClick();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{addLabel}</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
