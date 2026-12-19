'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import {
  Search,
  ChevronUp,
  ChevronDown,
  X,
  List,
  AlertCircle,
} from 'lucide-react';
import { useTableSearch } from '@/context/TableSearchContext';
import { UniversalTooltip } from '@/components/ui/UniversalTooltip';
import { cn } from '@/utils/cn';

interface FindMatch {
  range: Range;
  snippet: string;
  element: Element | null;
}

export function PageFindBar() {
  const pathname = usePathname();
  const { isPageFindOpen, closePageFind } = useTableSearch();

  const [query, setQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [showList, setShowList] = useState(false);
  const [regexError, setRegexError] = useState<string | null>(null);
  const [matches, setMatches] = useState<FindMatch[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);

  const clearHighlights = useCallback(() => {
    try {
      const cssAny = globalThis.CSS as any;
      if (cssAny?.highlights) {
        cssAny.highlights.delete('fintrack-find');
        cssAny.highlights.delete('fintrack-find-active');
      }
    } catch {
      // Ignore if Custom Highlight API is unavailable
    }
  }, []);

  const applyHighlights = useCallback(
    (found: FindMatch[], currentIdx: number) => {
      try {
        const cssAny = globalThis.CSS as any;
        const HighlightCtor = (globalThis as any).Highlight;
        if (!cssAny?.highlights || !HighlightCtor) return;

        cssAny.highlights.delete('fintrack-find');
        cssAny.highlights.delete('fintrack-find-active');

        if (found.length === 0) return;
        const allRanges = found.map((m) => m.range);
        cssAny.highlights.set('fintrack-find', new HighlightCtor(...allRanges));
        if (currentIdx >= 0 && found[currentIdx]) {
          cssAny.highlights.set('fintrack-find-active', new HighlightCtor(found[currentIdx].range));
        }
      } catch {
        // Silently degrade if unsupported
      }
    },
    []
  );

  // Close & clear highlights on route change
  useEffect(() => {
    clearHighlights();
    setMatches([]);
    setActiveIndex(-1);
    closePageFind();
  }, [pathname, clearHighlights, closePageFind]);

  // Focus input on open; clear highlights on close
  useEffect(() => {
    if (isPageFindOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    } else {
      clearHighlights();
      setShowList(false);
    }
    return () => {
      clearHighlights();
    };
  }, [isPageFindOpen, clearHighlights]);

  // Build regex and scan #main-content-scroll text nodes
  useEffect(() => {
    if (!isPageFindOpen) return;
    const raw = query;
    if (!raw) {
      setRegexError(null);
      setMatches([]);
      setActiveIndex(-1);
      clearHighlights();
      return;
    }

    let regex: RegExp;
    try {
      const escaped = useRegex ? raw : raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = wholeWord ? `\\b(?:${escaped})\\b` : escaped;
      regex = new RegExp(pattern, matchCase ? 'g' : 'gi');
      setRegexError(null);
    } catch (err: any) {
      setRegexError(err?.message || 'Invalid regex');
      setMatches([]);
      setActiveIndex(-1);
      clearHighlights();
      return;
    }

    const root = document.getElementById('main-content-scroll') || document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('#fintrack-page-find-bar')) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') {
          return NodeFilter.FILTER_REJECT;
        }
        const style = window.getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return NodeFilter.FILTER_REJECT;
        }
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const found: FindMatch[] = [];
    const MAX_MATCHES = 500;
    let node: Node | null;

    while ((node = walker.nextNode()) && found.length < MAX_MATCHES) {
      const text = node.nodeValue || '';
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null && found.length < MAX_MATCHES) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);

        const start = Math.max(0, m.index - 22);
        const end = Math.min(text.length, m.index + m[0].length + 28);
        const snippet =
          (start > 0 ? '…' : '') +
          text.slice(start, end).replace(/\s+/g, ' ').trim() +
          (end < text.length ? '…' : '');

        found.push({
          range,
          snippet,
          element: node.parentElement,
        });
      }
    }

    setMatches(found);
    const nextIdx = found.length > 0 ? 0 : -1;
    setActiveIndex(nextIdx);
    applyHighlights(found, nextIdx);

    if (nextIdx >= 0 && found[0]?.element) {
      found[0].element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [isPageFindOpen, query, matchCase, wholeWord, useRegex, applyHighlights, clearHighlights]);

  const jumpTo = useCallback(
    (idx: number) => {
      if (matches.length === 0) return;
      const wrapped = ((idx % matches.length) + matches.length) % matches.length;
      setActiveIndex(wrapped);
      applyHighlights(matches, wrapped);
      const target = matches[wrapped];
      if (target?.element) {
        // Auto-expand collapsed <details> if match is inside
        const details = target.element.closest('details');
        if (details && !details.open) details.open = true;
        target.element.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    },
    [matches, applyHighlights]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePageFind();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      jumpTo(e.shiftKey ? activeIndex - 1 : activeIndex + 1);
    }
  };

  if (!isPageFindOpen) return null;

  return (
    <div
      id="fintrack-page-find-bar"
      className="fixed top-16 right-4 md:right-16 z-50 w-[min(92vw,420px)] bg-white rounded-2xl border border-slate-200/95 shadow-[0_18px_45px_rgba(15,23,42,0.18)] overflow-clip animate-in fade-in slide-in-from-top-2 duration-150 select-none"
    >
      <style>{`
        ::highlight(fintrack-find) { background-color: #fef08a; color: #0f172a; }
        ::highlight(fintrack-find-active) { background-color: #2652c8; color: #ffffff; }
      `}</style>
      {/* Main Finder Bar */}
      <div className="flex items-center gap-1.5 px-3 py-2">
        <Search className="w-4 h-4 text-[#2652C8] shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Find on page..."
          className="flex-1 min-w-0 text-xs sm:text-[13px] font-medium text-slate-900 placeholder:text-slate-400 bg-transparent outline-none caret-[#2652C8]"
        />

        {/* Match Count */}
        {query && !regexError && (
          <span className="text-[11px] font-mono font-semibold text-slate-500 whitespace-nowrap px-1">
            {matches.length === 0 ? '0 / 0' : `${activeIndex + 1} / ${matches.length}`}
          </span>
        )}

        {/* Advanced Toggles */}
        <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1.5">
          <UniversalTooltip content="Match Case" side="bottom" delayMs={150}>
            <button
              type="button"
              onClick={() => setMatchCase((v) => !v)}
              className={cn(
                'w-6 h-6 rounded-md text-[11px] font-bold font-mono flex items-center justify-center transition-colors cursor-pointer',
                matchCase
                  ? 'bg-[#2652C8] text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              Aa
            </button>
          </UniversalTooltip>

          <UniversalTooltip content="Whole Word" side="bottom" delayMs={150}>
            <button
              type="button"
              onClick={() => setWholeWord((v) => !v)}
              className={cn(
                'w-6 h-6 rounded-md text-[10px] font-bold font-mono flex items-center justify-center transition-colors cursor-pointer underline decoration-1 underline-offset-2',
                wholeWord
                  ? 'bg-[#2652C8] text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              ab
            </button>
          </UniversalTooltip>

          <UniversalTooltip content="Regular Expression" side="bottom" delayMs={150}>
            <button
              type="button"
              onClick={() => setUseRegex((v) => !v)}
              className={cn(
                'w-6 h-6 rounded-md text-[11px] font-bold font-mono flex items-center justify-center transition-colors cursor-pointer',
                useRegex
                  ? 'bg-[#2652C8] text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              .*
            </button>
          </UniversalTooltip>
        </div>

        {/* Navigation + Jump List + Close */}
        <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1.5">
          <button
            type="button"
            onClick={() => jumpTo(activeIndex - 1)}
            disabled={matches.length === 0}
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            title="Previous match (Shift+Enter)"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => jumpTo(activeIndex + 1)}
            disabled={matches.length === 0}
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            title="Next match (Enter)"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <UniversalTooltip content="Match jump list" side="bottom" delayMs={150}>
            <button
              type="button"
              onClick={() => setShowList((v) => !v)}
              disabled={matches.length === 0}
              className={cn(
                'w-6 h-6 rounded-md flex items-center justify-center transition-colors disabled:opacity-35 cursor-pointer',
                showList
                  ? 'bg-blue-50 text-[#2652C8]'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </UniversalTooltip>
          <button
            type="button"
            onClick={closePageFind}
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Regex Error */}
      {regexError && (
        <div className="px-3 py-1.5 bg-rose-50 border-t border-rose-200 flex items-center gap-1.5 text-[11px] font-medium text-rose-700">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{regexError}</span>
        </div>
      )}

      {/* Match Jump List Preview */}
      {showList && matches.length > 0 && (
        <div className="max-h-52 overflow-y-auto border-t border-slate-200/80 divide-y divide-slate-100 bg-slate-50/50">
          {matches.slice(0, 60).map((m, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => jumpTo(idx)}
              className={cn(
                'w-full px-3 py-1.5 text-left text-[11px] flex items-center gap-2 transition-colors cursor-pointer',
                idx === activeIndex
                  ? 'bg-blue-50 text-[#2652C8] font-semibold'
                  : 'text-slate-600 hover:bg-white'
              )}
            >
              <span className="font-mono text-[10px] text-slate-400 shrink-0 w-6">
                #{idx + 1}
              </span>
              <span className="truncate">{m.snippet}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
