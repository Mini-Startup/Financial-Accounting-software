'use client';

import { useEffect, useRef, useState } from 'react';

export interface UseDelayedLoadingOptions {
  /** Delay before showing loading indicator (prevents flash on fast responses). Default: 150ms */
  delayMs?: number;
  /** Minimum time loading indicator stays visible once shown. Default: 300ms */
  minMs?: number;
  /** Time after which slow/retry state becomes true. Default: 10000ms */
  timeoutMs?: number;
}

export interface UseDelayedLoadingResult {
  /** True when the loading UI should actually be rendered */
  showLoading: boolean;
  /** True when loading has exceeded timeoutMs and a retry action should be offered */
  isSlow: boolean;
}

/**
 * Prevents loading spinner flicker and surfaces a retry hint on slow requests.
 * - Waits `delayMs` (150ms) before showing loading UI.
 * - Keeps loading UI visible for at least `minMs` (300ms) once shown.
 * - Sets `isSlow` after `timeoutMs` (10s) so UI can offer Retry.
 */
export function useDelayedLoading(
  isLoading: boolean,
  options: UseDelayedLoadingOptions = {}
): UseDelayedLoadingResult {
  const { delayMs = 150, minMs = 300, timeoutMs = 10000 } = options;

  const [showLoading, setShowLoading] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const shownAtRef = useRef<number | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const minTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearTimers = () => {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (minTimerRef.current) {
        clearTimeout(minTimerRef.current);
        minTimerRef.current = null;
      }
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }
    };

    if (isLoading) {
      if (minTimerRef.current) {
        clearTimeout(minTimerRef.current);
        minTimerRef.current = null;
      }

      if (shownAtRef.current === null) {
        delayTimerRef.current = setTimeout(() => {
          shownAtRef.current = Date.now();
          setShowLoading(true);
        }, delayMs);
      }

      slowTimerRef.current = setTimeout(() => {
        setIsSlow(true);
      }, timeoutMs);
    } else {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }
      setIsSlow(false);

      if (shownAtRef.current !== null) {
        const elapsed = Date.now() - shownAtRef.current;
        const remaining = Math.max(0, minMs - elapsed);
        if (remaining > 0) {
          minTimerRef.current = setTimeout(() => {
            shownAtRef.current = null;
            setShowLoading(false);
          }, remaining);
        } else {
          shownAtRef.current = null;
          setShowLoading(false);
        }
      } else {
        setShowLoading(false);
      }
    }

    return clearTimers;
  }, [isLoading, delayMs, minMs, timeoutMs]);

  return { showLoading, isSlow };
}
