'use client';

import { useState, useEffect, useMemo } from 'react';
import { UniversalDropdown, DropdownOption } from './UniversalDropdown';
import { UniversalDatePicker } from './UniversalDatePicker';
import { Calendar, ListFilter } from 'lucide-react';
import { formatDateForInput } from '@/utils/dateUtils';
import { formatExpiryToDDMMMYY } from '@/utils/securityName';
import { apiFetch } from '@/utils/apiClient';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDateDisplay(iso: string): string {
  const [y, m, d] = iso.split('-');
  const mIdx = parseInt(m, 10) - 1;
  if (!y || mIdx < 0 || mIdx > 11 || !d) return iso;
  return `${d} ${SHORT_MONTHS[mIdx]} ${y}`;
}

export interface ExpiryDropdownProps {
  value: string;
  onChange: (dateVal: string) => void;
  tradeDate?: string;
  expiryList?: any[];
  disabled?: boolean;
  variant?: 'default' | 'seamless';
  placeholder?: string;
  className?: string;
  onBlur?: () => void;
  id?: string;
}

export function ExpiryDropdown({
  value,
  onChange,
  tradeDate,
  expiryList: externalExpiryList,
  disabled = false,
  variant = 'default',
  placeholder = 'Select Expiry',
  className,
  onBlur,
  id,
}: ExpiryDropdownProps) {
  const [internalList, setInternalList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(!externalExpiryList);
  const [isCustomDate, setIsCustomDate] = useState<boolean>(false);

  // Fetch expiry dates if not provided by parent
  useEffect(() => {
    if (externalExpiryList) {
      setInternalList(externalExpiryList);
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const fetchExpiries = async () => {
      try {
        setIsLoading(true);
        const res = await apiFetch('/expiry-dates');
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data)) {
            setInternalList(data);
          }
        }
      } catch (err) {
        console.error('Failed to load expiry dates:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchExpiries();
    const handleExpiriesUpdated = () => {
      fetchExpiries();
    };
    window.addEventListener('expiry-dates-updated', handleExpiriesUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('expiry-dates-updated', handleExpiriesUpdated);
    };
  }, [externalExpiryList]);

  // If value is set to a custom date not in master options, detect it
  useEffect(() => {
    if (!value || isLoading) return;
    const normVal = formatDateForInput(value);
    if (!normVal) return;
    const match = internalList.some(
      (exp) =>
        exp.date === value ||
        exp.normalizedDate === value ||
        formatDateForInput(exp.normalizedDate || exp.date) === normVal
    );
    if (!match) {
      setIsCustomDate(true);
    }
  }, [value, internalList, isLoading]);

  // Formatted master options
  const masterOptions: DropdownOption[] = useMemo(() => {
    const tradeDateNorm = tradeDate ? formatDateForInput(tradeDate) : null;
    const seen = new Set<string>();

    return (internalList || [])
      .map((exp: any) => formatDateForInput(exp.normalizedDate || exp.date || exp.expiryDate))
      .filter((expNorm: string) => {
        if (!expNorm || seen.has(expNorm)) return false;
        if (tradeDateNorm && expNorm < tradeDateNorm) return false;
        seen.add(expNorm);
        return true;
      })
      .sort((a: string, b: string) => b.localeCompare(a))
      .map((expNorm: string) => {
        const formatted = formatDateDisplay(expNorm);
        const code = formatExpiryToDDMMMYY(expNorm);
        return {
          value: expNorm,
          label: formatted,
          sublabel: code ? `Exchange Code: ${code}` : undefined,
        };
      });
  }, [internalList, tradeDate]);

  if (isCustomDate) {
    return (
      <div className="flex items-center gap-1.5 w-full">
        <div className="flex-1 min-w-0">
          <UniversalDatePicker
            id={id}
            value={value}
            onChange={(newDate) => {
              onChange(newDate);
            }}
            disabled={disabled}
            variant={variant}
            placeholder="DD-MM-YYYY"
            className={className}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setIsCustomDate(false);
            if (masterOptions.length > 0) {
              onChange(masterOptions[0].value);
            }
          }}
          title="Switch back to Master Expiry List"
          className="h-[36px] px-2.5 shrink-0 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#EAF0FD] hover:border-[#2358D5]/40 text-[12px] font-medium text-[#2358D5] inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          <ListFilter className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Master</span>
        </button>
      </div>
    );
  }

  return (
    <UniversalDropdown
      id={id}
      value={value}
      options={masterOptions}
      preserveOrder={true}
      loading={isLoading}
      disabled={disabled}
      variant={variant}
      placeholder={placeholder}
      className={className}
      onChange={(newVal) => {
        onChange(newVal);
        if (onBlur) onBlur();
      }}
      stickyTopOption={{
        value: '__custom__',
        label: 'Custom Date...',
        sublabel: 'Enter specific date',
        icon: <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />,
        onClick: () => {
          setIsCustomDate(true);
        },
      }}
    />
  );
}
