'use client';

import { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, AlertCircle, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatDateForInput, formatTypingDate, parseDateDetailed } from '@/utils/dateUtils';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDateDisplay(val: string | null | undefined): string {
  if (!val) return '';
  const iso = formatDateForInput(val);
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  const mIdx = parseInt(m, 10) - 1;
  if (!y || mIdx < 0 || mIdx > 11 || !d) return '';
  return `${d} ${SHORT_MONTHS[mIdx]} ${y}`;
}

export interface UniversalDatePickerProps {
  value: string; // YYYY-MM-DD or flexible format
  onChange: (newValue: string) => void;
  allowRange?: boolean;
  endDate?: string;
  onRangeChange?: (range: { startDate: string; endDate: string }) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  variant?: 'default' | 'seamless';
  id?: string;
  error?: string;
  compact?: boolean;
}

interface Coords {
  top?: number;
  bottom?: number;
  left: number;
  openUpward: boolean;
}

export function UniversalDatePicker({
  value,
  onChange,
  allowRange = false,
  endDate = '',
  onRangeChange,
  minDate,
  maxDate,
  placeholder = 'DD-MM-YYYY',
  disabled = false,
  className,
  variant = 'default',
  id,
  error,
  compact = false,
}: UniversalDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => formatDateDisplay(value));
  const [localError, setLocalError] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [rangeMode, setRangeMode] = useState<boolean>(() => {
    const s = formatDateForInput(value);
    const e = formatDateForInput(endDate);
    return Boolean(allowRange && s && e && s !== e);
  });
  const [draftStart, setDraftStart] = useState<string>(() => formatDateForInput(value));
  const [draftEnd, setDraftEnd] = useState<string>(() => formatDateForInput(endDate || value));
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef<string>(value);

  const emitChange = (nextVal: string, nextEnd?: string) => {
    lastEmittedRef.current = nextVal;
    onChange(nextVal);
    if (allowRange && onRangeChange) {
      onRangeChange({
        startDate: nextVal,
        endDate: nextEnd !== undefined ? nextEnd : nextVal,
      });
    }
  };

  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setTextValue(formatDateDisplay(value));
      setLocalError(null);
    }
  }

  const calculateCoords = useCallback((): Coords | null => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();

    const calendarHeight = 310;
    const calendarWidth = 280;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < calendarHeight && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + calendarWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - calendarWidth - 12);
    }
    if (left < 12) {
      left = 12;
    }

    if (openUpward) {
      return {
        bottom: window.innerHeight - rect.top + 4,
        left,
        openUpward: true,
      };
    }

    return {
      top: rect.bottom + 4,
      left,
      openUpward: false,
    };
  }, []);

  const updateCoords = useCallback(() => {
    const newCoords = calculateCoords();
    if (newCoords) {
      setCoords(newCoords);
    }
  }, [calculateCoords]);

  // Calendar View month/year state
  const parseToDate = (str: string): Date => {
    const norm = formatDateForInput(str);
    if (!norm) return new Date();
    const [y, m, d] = norm.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  const activeDate = parseToDate(value || textValue);
  const [viewYear, setViewYear] = useState(activeDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(activeDate.getMonth());
  const [pickerView, setPickerView] = useState<'DAYS' | 'MONTHS' | 'YEARS'>('DAYS');
  const [yearRangeStart, setYearRangeStart] = useState(() => Math.floor(activeDate.getFullYear() / 12) * 12);

  const openPicker = () => {
    if (disabled) return;
    const initialCoords = calculateCoords();
    if (initialCoords) {
      setCoords(initialCoords);
    }
    const d = parseToDate(value || textValue);
    const s = formatDateForInput(value);
    const e = formatDateForInput(endDate);
    setDraftStart(s);
    setDraftEnd(e || s);
    setHoverDate(null);
    setRangeMode(Boolean(allowRange && s && e && s !== e));
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setYearRangeStart(Math.floor(d.getFullYear() / 12) * 12);
    setPickerView('DAYS');
    setIsOpen(true);
  };

  const closePicker = () => {
    setIsOpen(false);
  };

  const togglePicker = () => {
    if (disabled) return;
    if (isOpen) {
      closePicker();
    } else {
      openPicker();
    }
  };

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

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        closePicker();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle input change: auto-format as digits are typed without forcing the user to type hyphens
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      setTextValue('');
      setLocalError(null);
      emitChange('');
      return;
    }

    // Auto-format digits into DD-MM-YY (user doesn't need to type hyphens)
    const formatted = formatTypingDate(raw);
    setTextValue(formatted);

    const parts = formatted.split(/[-/.]/);
    const yearPart = parts[2] || '';
    const isCompleteYear = parts.length === 3 && (yearPart.length === 2 || yearPart.length === 4);

    if (isCompleteYear) {
      const result = parseDateDetailed(formatted);
      if (!result.isValid) {
        setLocalError(result.error || 'Invalid date (DD-MM-YYYY)');
        emitChange('');
      } else if (result.iso) {
        if (minDate && result.iso < formatDateForInput(minDate)) {
          setLocalError(`Date cannot be before ${formatDateDisplay(minDate)}`);
          emitChange('');
        } else if (maxDate && result.iso > formatDateForInput(maxDate)) {
          setLocalError(`Date cannot be after ${formatDateDisplay(maxDate)}`);
          emitChange('');
        } else {
          setLocalError(null);
          emitChange(result.iso);
        }
      }
    } else {
      // In the middle of typing digits (e.g. "04", "04-02", or "04-02-2")
      // Check if partial day or month typed so far is already clearly invalid
      if (parts[0] && parts[0].length === 2) {
        const d = parseInt(parts[0], 10);
        if (d < 1 || d > 31) {
          setLocalError('Day must be between 01 and 31');
          emitChange('');
          return;
        }
      }
      if (parts[1] && parts[1].length === 2) {
        const m = parseInt(parts[1], 10);
        if (m < 1 || m > 12) {
          setLocalError('Month must be between 01 and 12');
          emitChange('');
          return;
        }
      }
      setLocalError(null);
      if (lastEmittedRef.current !== '') {
        emitChange('');
      }
    }
  };

  // Handle typing blur & smart year expansion
  const handleBlur = () => {
    if (!textValue.trim()) {
      emitChange('');
      setLocalError(null);
      return;
    }

    const result = parseDateDetailed(textValue);
    if (!result.isValid || !result.iso) {
      setLocalError(result.error || 'Invalid date (DD-MM-YYYY)');
      emitChange('');
      return;
    }

    if (minDate && result.iso < formatDateForInput(minDate)) {
      setLocalError(`Date cannot be before ${formatDateDisplay(minDate)}`);
      emitChange('');
      return;
    }
    if (maxDate && result.iso > formatDateForInput(maxDate)) {
      setLocalError(`Date cannot be after ${formatDateDisplay(maxDate)}`);
      emitChange('');
      return;
    }

    setLocalError(null);
    setTextValue(formatDateDisplay(result.iso));
    emitChange(result.iso);
  };

  // Calendar Days generator
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

  const daysGrid: Array<{ day: number; dateStr: string; isCurrentMonth: boolean }> = [];
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const m = viewMonth === 0 ? 12 : viewMonth;
    const y = viewMonth === 0 ? viewYear - 1 : viewYear;
    daysGrid.push({
      day: dayNum,
      dateStr: `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }

  for (let i = 1; i <= daysInMonth; i++) {
    daysGrid.push({
      day: i,
      dateStr: `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
      isCurrentMonth: true,
    });
  }

  const remaining = (7 - (daysGrid.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    const m = viewMonth === 11 ? 1 : viewMonth + 2;
    const y = viewMonth === 11 ? viewYear + 1 : viewYear;
    daysGrid.push({
      day: i,
      dateStr: `${y}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }

  const selectedIso = formatDateForInput(value);
  const endIso = formatDateForInput(endDate);
  const isMultiDayRange = Boolean(allowRange && selectedIso && endIso && selectedIso !== endIso);
  const displayInputValue = isMultiDayRange
    ? `${formatDateDisplay(selectedIso)} – ${formatDateDisplay(endIso)}`
    : textValue;
  const activeError = error || localError;

  return (
    <div ref={containerRef} className={cn('relative flex flex-col gap-1 w-full', className)}>
      <div
        className={cn(
          'flex items-center rounded-lg transition-all duration-150',
          activeError
            ? 'border border-[#B42318] ring-2 ring-[#B42318]/20 bg-[#FDECEA]/30 text-[#0F172A]'
            : variant === 'seamless'
            ? cn(
                'border border-transparent bg-[#F8FAFC] hover:bg-[#F1F5F9] hover:border-[#CBD5E1]',
                'focus-within:border-[#2358D5] focus-within:ring-2 focus-within:ring-[#2358D5]/25 focus-within:bg-white',
                isOpen && 'border-[#2358D5] ring-2 ring-[#2358D5]/25 bg-white'
              )
            : cn(
                'bg-white border border-[#CBD5E1]',
                'focus-within:border-[#2358D5] focus-within:ring-2 focus-within:ring-[#2358D5]/25'
              ),
          disabled && 'opacity-60 bg-slate-50 cursor-not-allowed'
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={displayInputValue}
          readOnly={isMultiDayRange}
          disabled={disabled}
          onClick={() => {
            if (isMultiDayRange && !isOpen) openPicker();
          }}
          onChange={handleInputChange}
          onBlur={() => {
            if (!isMultiDayRange) handleBlur();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (!isMultiDayRange) handleBlur();
              if (isOpen) setIsOpen(false);
            } else if (e.key === 'Tab') {
              if (!isMultiDayRange) handleBlur();
              if (isOpen) setIsOpen(false);
            } else if (e.key === 'Escape') {
              if (isOpen) {
                e.preventDefault();
                setIsOpen(false);
              }
            } else if (e.key === 'ArrowDown' && !isOpen) {
              e.preventDefault();
              openPicker();
            }
          }}
          placeholder={placeholder}
          maxLength={isMultiDayRange ? 28 : 14}
          className={cn(
            'w-full tabular-nums text-[#0F172A] placeholder:text-[#64748B] outline-none bg-transparent',
            isMultiDayRange && 'cursor-pointer',
            compact ? 'h-[28px] px-2 text-[12px]' : 'h-[36px] px-3 text-[13px]'
          )}
        />

        {(value || endDate || textValue) && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              emitChange('', '');
              setTextValue('');
              setDraftStart('');
              setDraftEnd('');
              setLocalError(null);
            }}
            className={cn(
              'text-slate hover:text-rose-600 rounded cursor-pointer',
              compact ? 'p-0.5' : 'p-1'
            )}
            title="Clear date"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={togglePicker}
          className={cn(
            'text-slate-500 hover:text-blue-600 transition-colors cursor-pointer select-none',
            compact ? 'p-1.5' : 'p-2'
          )}
          title={isOpen ? 'Close Calendar' : 'Open Calendar'}
        >
          <CalendarIcon className="w-4 h-4" />
        </button>
      </div>

      {activeError && (
        <span className="flex items-center gap-1.5 text-[11.5px] text-[#B42318] font-medium mt-0.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{activeError}</span>
        </span>
      )}

      {/* Calendar Popup Portal */}
      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            data-portal="datepicker"
            data-universal-datepicker="true"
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
              width: 280,
              zIndex: 999999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl p-3 duration-100"
          >
            {/* Date Range ON/OFF Switch (when range is supported) */}
            {allowRange && (
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                <span className="text-[11px] font-semibold text-slate-600">Date Range</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rangeMode}
                  onClick={() => {
                    const next = !rangeMode;
                    setRangeMode(next);
                    if (!next && draftStart) {
                      setDraftEnd(draftStart);
                    }
                  }}
                  className={cn(
                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer',
                    rangeMode ? 'bg-[#2358D5]' : 'bg-[#CBD5E1]'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform',
                      rangeMode ? 'translate-x-4.5' : 'translate-x-1'
                    )}
                  />
                </button>
              </div>
            )}

            {/* Calendar Header */}
            <div className="flex items-center justify-between mb-2">
              <button
                type="button"
                onClick={() => {
                  if (pickerView === 'YEARS') {
                    setYearRangeStart((y) => y - 12);
                  } else if (pickerView === 'MONTHS') {
                    setViewYear((y) => y - 1);
                  } else if (viewMonth === 0) {
                    setViewMonth(11);
                    setViewYear(viewYear - 1);
                  } else {
                    setViewMonth(viewMonth - 1);
                  }
                }}
                className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title={pickerView === 'YEARS' ? 'Previous 12 years' : pickerView === 'MONTHS' ? 'Previous year' : 'Previous month'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPickerView((v) => (v === 'MONTHS' ? 'DAYS' : 'MONTHS'))}
                  className={cn(
                    'px-2 py-0.5 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer',
                    pickerView === 'MONTHS'
                      ? 'bg-[#2358D5] text-white'
                      : 'text-[#0F172A] hover:bg-[#EAF0FD] hover:text-[#2358D5]'
                  )}
                  title="Select month"
                >
                  {monthNames[viewMonth]}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setYearRangeStart(Math.floor(viewYear / 12) * 12);
                    setPickerView((v) => (v === 'YEARS' ? 'DAYS' : 'YEARS'));
                  }}
                  className={cn(
                    'px-2 py-0.5 rounded-[6px] text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                    pickerView === 'YEARS'
                      ? 'bg-[#2358D5] text-white'
                      : 'text-[#0F172A] hover:bg-[#EAF0FD] hover:text-[#2358D5]'
                  )}
                  title="Select year"
                >
                  {viewYear}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (pickerView === 'YEARS') {
                    setYearRangeStart((y) => y + 12);
                  } else if (pickerView === 'MONTHS') {
                    setViewYear((y) => y + 1);
                  } else if (viewMonth === 11) {
                    setViewMonth(0);
                    setViewYear(viewYear + 1);
                  } else {
                    setViewMonth(viewMonth + 1);
                  }
                }}
                className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title={pickerView === 'YEARS' ? 'Next 12 years' : pickerView === 'MONTHS' ? 'Next year' : 'Next month'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {pickerView === 'YEARS' ? (
              <div className="grid grid-cols-3 gap-1.5 py-2">
                {Array.from({ length: 12 }, (_, idx) => yearRangeStart + idx).map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setViewYear(yr);
                      setPickerView('MONTHS');
                    }}
                    className={cn(
                      'py-2 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer',
                      yr === viewYear
                        ? 'bg-[#2652C8] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-blue-50 hover:text-[#2652C8]'
                    )}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            ) : pickerView === 'MONTHS' ? (
              <div className="grid grid-cols-3 gap-1.5 py-2">
                {monthNames.map((mName, mIdx) => (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      setViewMonth(mIdx);
                      setPickerView('DAYS');
                    }}
                    className={cn(
                      'py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                      mIdx === viewMonth
                        ? 'bg-[#2652C8] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-blue-50 hover:text-[#2652C8]'
                    )}
                  >
                    {mName.slice(0, 3)}
                  </button>
                ))}
              </div>
            ) : (
              <>
                {/* Weekdays */}
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  <span>Su</span>
                  <span>Mo</span>
                  <span>Tu</span>
                  <span>We</span>
                  <span>Th</span>
                  <span>Fr</span>
                  <span>Sa</span>
                </div>

                {/* Days */}
                <div className="grid grid-cols-7 gap-1 text-xs">
                  {daysGrid.map((item, idx) => {
                    const effStart = rangeMode ? draftStart : selectedIso;
                    const effEnd = rangeMode ? (draftEnd || (draftStart && hoverDate ? hoverDate : draftStart)) : selectedIso;
                    const rangeMin = effStart && effEnd ? (effStart <= effEnd ? effStart : effEnd) : effStart;
                    const rangeMax = effStart && effEnd ? (effStart <= effEnd ? effEnd : effStart) : effStart;

                    const isStart = Boolean(rangeMode && effStart && item.dateStr === rangeMin);
                    const isEnd = Boolean(rangeMode && rangeMax && item.dateStr === rangeMax);
                    const isInRange = Boolean(
                      rangeMode && rangeMin && rangeMax && item.dateStr > rangeMin && item.dateStr < rangeMax
                    );
                    const isSelected = rangeMode ? (isStart || isEnd) : item.dateStr === selectedIso;
                    const now = new Date();
                    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                    const isToday = item.dateStr === todayStr;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => {
                          if (rangeMode && draftStart && !draftEnd) {
                            setHoverDate(item.dateStr);
                          }
                        }}
                        onClick={() => {
                          if (!rangeMode) {
                            emitChange(item.dateStr, item.dateStr);
                            setTextValue(formatDateDisplay(item.dateStr));
                            setLocalError(null);
                            setIsOpen(false);
                            return;
                          }
                          if (!draftStart || (draftStart && draftEnd)) {
                            setDraftStart(item.dateStr);
                            setDraftEnd('');
                            setHoverDate(null);
                          } else {
                            const finalStart = item.dateStr < draftStart ? item.dateStr : draftStart;
                            const finalEnd = item.dateStr < draftStart ? draftStart : item.dateStr;
                            setDraftStart(finalStart);
                            setDraftEnd(finalEnd);
                            setHoverDate(null);
                            emitChange(finalStart, finalEnd);
                            setTextValue(formatDateDisplay(finalStart));
                            setLocalError(null);
                            setIsOpen(false);
                          }
                        }}
                        className={cn(
                          'py-1.5 rounded-[6px] text-center tabular-nums text-[12px] transition-colors cursor-pointer',
                          !item.isCurrentMonth && 'text-[#94A3B8]',
                          item.isCurrentMonth && !isSelected && !isInRange && !isToday && 'text-[#0F172A] hover:bg-[#EAF0FD]',
                          isInRange && 'bg-[#EAF0FD] text-[#2358D5] font-medium',
                          item.isCurrentMonth && !isSelected && !isInRange && isToday && 'text-[#2358D5] font-semibold ring-1 ring-[#2358D5]/40 bg-[#EAF0FD]/50',
                          isSelected && 'bg-[#2358D5] text-white font-semibold'
                        )}
                      >
                        {item.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Calendar Footer: Clear (and Apply in Range mode) — No presets */}
            <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  emitChange('', '');
                  setTextValue('');
                  setDraftStart('');
                  setDraftEnd('');
                  setLocalError(null);
                  setIsOpen(false);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors cursor-pointer px-1 py-0.5 rounded"
              >
                Clear
              </button>
              {rangeMode && (
                <button
                  type="button"
                  disabled={!draftStart}
                  onClick={() => {
                    const finalStart = draftStart;
                    const finalEnd = draftEnd || draftStart;
                    emitChange(finalStart, finalEnd);
                    setTextValue(formatDateDisplay(finalStart));
                    setLocalError(null);
                    setIsOpen(false);
                  }}
                  className="h-[28px] px-3 text-[12px] font-medium text-white bg-[#2358D5] hover:bg-[#1B46B0] disabled:opacity-45 transition-colors cursor-pointer rounded-[8px]"
                >
                  Apply
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
