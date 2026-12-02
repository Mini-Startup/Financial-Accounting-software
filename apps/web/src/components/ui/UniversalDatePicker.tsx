'use client';

import { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, AlertCircle, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatDateForInput, formatDateToDDMMYY, formatTypingDate, normalizeYear, parseDateDetailed } from '@/utils/dateUtils';

export interface UniversalDatePickerProps {
  value: string; // YYYY-MM-DD or flexible format
  onChange: (newValue: string) => void;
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
  minDate,
  maxDate,
  placeholder = 'DD-MM-YY',
  disabled = false,
  className,
  variant = 'default',
  id,
  error,
  compact = false,
}: UniversalDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => formatDateToDDMMYY(value));
  const [localError, setLocalError] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef<string>(value);

  const emitChange = (nextVal: string) => {
    lastEmittedRef.current = nextVal;
    onChange(nextVal);
  };

  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setTextValue(formatDateToDDMMYY(value));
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
        setLocalError(result.error || 'Invalid date (DD-MM-YY)');
        emitChange('');
      } else if (result.iso) {
        if (minDate && result.iso < formatDateForInput(minDate)) {
          setLocalError(`Date cannot be before ${formatDateToDDMMYY(minDate)}`);
          emitChange('');
        } else if (maxDate && result.iso > formatDateForInput(maxDate)) {
          setLocalError(`Date cannot be after ${formatDateToDDMMYY(maxDate)}`);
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
      setLocalError(result.error || 'Invalid date (DD-MM-YY)');
      emitChange('');
      return;
    }

    if (minDate && result.iso < formatDateForInput(minDate)) {
      setLocalError(`Date cannot be before ${formatDateToDDMMYY(minDate)}`);
      emitChange('');
      return;
    }
    if (maxDate && result.iso > formatDateForInput(maxDate)) {
      setLocalError(`Date cannot be after ${formatDateToDDMMYY(maxDate)}`);
      emitChange('');
      return;
    }

    setLocalError(null);
    setTextValue(formatDateToDDMMYY(result.iso));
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
  const activeError = error || localError;

  return (
    <div ref={containerRef} className={cn('relative flex flex-col gap-1 w-full', className)}>
      <div
        className={cn(
          'flex items-center rounded-lg transition-all duration-150',
          activeError
            ? 'border border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/20 text-rose-950'
            : variant === 'seamless'
            ? cn(
                'border border-transparent bg-slate-50/70 hover:bg-slate-100/90 hover:border-slate-300 shadow-none',
                'focus-within:border-[#2652C8] focus-within:ring-2 focus-within:ring-blue-100 focus-within:bg-white focus-within:shadow-2xs',
                isOpen && 'border-[#2652C8] ring-2 ring-blue-100 bg-white shadow-2xs'
              )
            : cn(
                'bg-white border border-slate-300 shadow-2xs',
                'focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100'
              ),
          disabled && 'opacity-60 bg-slate-50 cursor-not-allowed'
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={textValue}
          disabled={disabled}
          onChange={handleInputChange}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleBlur();
              if (isOpen) setIsOpen(false);
            } else if (e.key === 'Tab') {
              handleBlur();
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
          maxLength={10}
          className={cn(
            'w-full font-mono tabular-nums text-charcoal placeholder:text-fog outline-none bg-transparent',
            compact ? 'h-8 px-2 text-xs' : 'h-9 px-3 text-xs'
          )}
        />

        {(value || textValue) && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              onChange('');
              setTextValue('');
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
        <span className="flex items-center gap-1.5 text-[11px] text-rose-600 font-semibold mt-0.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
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
            className="bg-white border border-slate-200 rounded-lg shadow-xl p-3 duration-100"
          >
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
                    'px-2 py-0.5 rounded-md text-xs font-bold transition-colors cursor-pointer',
                    pickerView === 'MONTHS'
                      ? 'bg-[#2652C8] text-white'
                      : 'text-slate-900 hover:bg-blue-50 hover:text-[#2652C8]'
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
                    'px-2 py-0.5 rounded-md text-xs font-bold font-mono transition-colors cursor-pointer',
                    pickerView === 'YEARS'
                      ? 'bg-[#2652C8] text-white'
                      : 'text-slate-900 hover:bg-blue-50 hover:text-[#2652C8]'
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
                    const isSelected = item.dateStr === selectedIso;
                    const now = new Date();
                    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                    const isToday = item.dateStr === todayStr;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onChange(item.dateStr);
                          setTextValue(formatDateToDDMMYY(item.dateStr));
                          setLocalError(null);
                          setIsOpen(false);
                        }}
                        className={cn(
                          'py-1.5 rounded-lg text-center font-mono text-[11px] transition-colors cursor-pointer',
                          !item.isCurrentMonth && 'text-slate-400',
                          item.isCurrentMonth && !isSelected && !isToday && 'text-slate-800 hover:bg-blue-50',
                          item.isCurrentMonth && !isSelected && isToday && 'text-[#2652C8] font-bold ring-1 ring-blue-300 bg-blue-50/50 hover:bg-blue-100/50',
                          isSelected && 'bg-[#2652C8] text-white font-bold shadow-xs'
                        )}
                      >
                        {item.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Calendar Footer: Clear & Today */}
            <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setTextValue('');
                  setLocalError(null);
                  setIsOpen(false);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors cursor-pointer px-1 py-0.5 rounded"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                  onChange(todayIso);
                  setTextValue(formatDateToDDMMYY(todayIso));
                  setLocalError(null);
                  setIsOpen(false);
                }}
                className="text-xs font-bold text-[#2652C8] hover:text-blue-800 transition-colors cursor-pointer px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-100"
              >
                Today
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
