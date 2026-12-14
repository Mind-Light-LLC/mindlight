import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Search } from 'lucide-react';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { getInstantNonprofitMatches } from '@lib/nonprofitSearchCache';
import { LandingResultCard } from './LandingResultCard';
import { useHeroSearchEmitter } from './heroSearchSignal';

const SANS = '"Manrope", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const INK_MUTED = '#6b6560';
const DEBOUNCE_MS = 90;
const MAX_RESULTS = 6;

const BASE_INPUT_STYLE: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '1.35rem 4rem 1.35rem 1.6rem',
  fontSize: 'clamp(17px, 1.7vw, 20px)',
  fontFamily: SANS,
  color: '#181818',
  background: 'rgba(255, 255, 255, 0.68)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  border: '1px solid rgba(255, 255, 255, 0.75)',
  borderRadius: '20px',
  outline: 'none',
  boxShadow: '0 10px 38px rgba(20, 40, 50, 0.14)',
  transform: 'translateZ(0)',
  willChange: 'transform',
  isolation: 'isolate',
};

const ICON_WRAP_STYLE: React.CSSProperties = {
  position: 'absolute',
  right: 22,
  top: '50%',
  transform: 'translateY(-50%)',
  display: 'inline-flex',
  color: '#8a6d1f',
};

const DROPDOWN_BASE_STYLE: React.CSSProperties = {
  position: 'fixed',
  zIndex: 9999,
  background: 'rgba(255, 255, 255, 0.94)',
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
  border: '1px solid rgba(255, 255, 255, 0.8)',
  borderRadius: '18px',
  boxShadow: '0 18px 48px rgba(20, 40, 50, 0.2)',
  padding: '0.5rem',
  maxHeight: 'min(320px, 38vh)',
  overflowY: 'auto',
  boxSizing: 'border-box',
};

const LIST_STYLE: React.CSSProperties = {
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.45rem',
};

const STATUS_MSG_STYLE: React.CSSProperties = {
  padding: '0.9rem 1rem',
  fontSize: '14px',
  color: INK_MUTED,
};

const RETRY_BTN_STYLE: React.CSSProperties = {
  padding: 0,
  border: 'none',
  background: 'none',
  font: 'inherit',
  color: '#8a6d1f',
  fontWeight: 600,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  cursor: 'pointer',
};

const rowHasWorkspace = (row: FederatedNonprofit): boolean =>
  row.source === 'mindlight' && Boolean(row.owner_id);

export interface NonprofitPickerFooterContext {
  query: string;
  resultCount: number;
  searchFailed: boolean;
}

export interface NonprofitPickerProps {
  onPick: (row: FederatedNonprofit) => void;
  autoFocus?: boolean;
  placeholder?: string;
  renderFooter?: (ctx: NonprofitPickerFooterContext) => React.ReactNode;
  style?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
  initialQuery?: string;
}

export function NonprofitPicker({
  onPick,
  autoFocus = true,
  placeholder = 'Search for your nonprofit',
  renderFooter,
  style,
  inputStyle,
  initialQuery,
}: NonprofitPickerProps): JSX.Element {
  const [query, setQuery] = useState(initialQuery ?? '');
  const [results, setResults] = useState<FederatedNonprofit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqIdRef = useRef(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [dropdownRect, setDropdownRect] = useState({ top: 0, left: 0, width: 0 });
  const hero = useHeroSearchEmitter();

  useEffect(() => {
    const myId = ++reqIdRef.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const controller = new AbortController();
    const q = query.trim();

    setFailed(false);
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      hero.clear();
      return undefined;
    }

    const instant = getInstantNonprofitMatches(q, MAX_RESULTS);
    if (instant.length > 0) {
      setResults(instant);
      setSearched(true);
      hero.found(instant[0]);
    } else {
      setResults([]);
      setSearched(false);
      hero.searching(q);
    }

    setLoading(true);
    debounceRef.current = setTimeout(() => {
      // eslint-disable-next-line no-restricted-syntax -- load federated search on first query so SimpleNonprofitLanding stays under its chunk budget
      void import('@lib/nonprofitFederatedSearch')
        .then(({ federatedNonprofitSearchWithOutcome }) =>
          federatedNonprofitSearchWithOutcome(
            q,
            (partial) => {
              if (reqIdRef.current !== myId || controller.signal.aborted) return;
              const sliced = partial.slice(0, MAX_RESULTS);
              setResults(sliced);
              if (sliced[0]) hero.found(sliced[0]);
              setSearched(true);
            },
            { signal: controller.signal },
          ),
        )
        .then((outcome) => {
          if (reqIdRef.current !== myId || controller.signal.aborted) return;
          const sliced = outcome.rows.slice(0, MAX_RESULTS);
          setResults(sliced);
          if (sliced[0]) hero.found(sliced[0]);
          else hero.clear();
          setFailed(outcome.allSourcesFailed);
          setLoading(false);
          setSearched(true);
        })
        .catch(() => {
          if (reqIdRef.current !== myId || controller.signal.aborted) return;
          setFailed(true);
          setLoading(false);
          setSearched(true);
          hero.clear();
        });
    }, DEBOUNCE_MS);

    return () => {
      reqIdRef.current += 1;
      controller.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, retryNonce, hero]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        setDismissed(true);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, []);

  const dropdownOpen = !dismissed && query.trim().length >= 2 && (loading || searched);

  useLayoutEffect(() => {
    if (!dropdownOpen) return undefined;
    const place = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (rect) setDropdownRect({ top: rect.bottom + 10, left: rect.left, width: rect.width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [dropdownOpen]);

  const ariaLabel = placeholder.toLowerCase().includes('by name')
    ? placeholder
    : `${placeholder} by name`;
  const trimmed = query.trim();

  return (
    <div ref={rootRef} style={{ position: 'relative', width: '100%', ...style }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setDismissed(false);
        }}
        onFocus={() => setDismissed(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDismissed(true);
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-expanded={dropdownOpen}
        autoFocus={autoFocus}
        data-testid="landing-search-input"
        style={{ ...BASE_INPUT_STYLE, ...inputStyle }}
      />
      <span aria-hidden style={ICON_WRAP_STYLE}>
        {loading ? (
          <Loader2 size={22} className="animate-spin" style={{ color: '#B78B31' }} />
        ) : (
          <Search size={22} strokeWidth={2.4} />
        )}
      </span>

      {dropdownOpen
        ? createPortal(
            <div
              ref={dropdownRef}
              data-testid="landing-results"
              style={{ ...DROPDOWN_BASE_STYLE, ...dropdownRect }}
            >
              {loading && results.length === 0 ? (
                <div style={STATUS_MSG_STYLE}>Searching…</div>
              ) : (
                <>
                  {results.length > 0 ? (
                    <ul style={LIST_STYLE}>
                      {results.map((row) => (
                        <LandingResultCard
                          key={`${row.id}-${row.ein ?? 'noein'}`}
                          row={row}
                          hasWorkspace={rowHasWorkspace(row)}
                          onPick={(picked) => {
                            hero.found(picked, true);
                            onPick(picked);
                          }}
                          onHighlight={hero.found}
                        />
                      ))}
                    </ul>
                  ) : failed ? (
                    <div data-testid="landing-search-error" style={STATUS_MSG_STYLE}>
                      We could not reach the search service. Check your connection and{' '}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setRetryNonce((n) => n + 1)}
                        style={RETRY_BTN_STYLE}
                      >
                        try again
                      </button>
                      .
                    </div>
                  ) : (
                    <div style={STATUS_MSG_STYLE}>No matches for “{trimmed}”.</div>
                  )}
                  {renderFooter
                    ? renderFooter({
                        query: trimmed,
                        resultCount: results.length,
                        searchFailed: failed,
                      })
                    : null}
                </>
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
