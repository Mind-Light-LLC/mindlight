import React, { useEffect, useMemo, useRef, useState } from 'react';

import styles from './PhilIntakeFieldRow.module.css';

type MapboxFeature = {
  id?: string;
  place_name?: string;
  text?: string;
};

const MAPBOX_TOKEN =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { VITE_MAPBOX_TOKEN?: string } }).env?.VITE_MAPBOX_TOKEN) ||
  '';

export type PhilAddressAutocompleteProps = {
  id: string;
  value: string;
  placeholder?: string;
  disabled: boolean;
  onChange: (id: string, v: string) => void;
};

export function PhilAddressAutocomplete({
  id,
  value,
  placeholder,
  disabled,
  onChange,
}: PhilAddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<MapboxFeature[]>([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const tokenAvailable = useMemo(() => Boolean(MAPBOX_TOKEN && MAPBOX_TOKEN.trim()), []);

  useEffect(() => {
    if (!tokenAvailable) return undefined;
    if (!value || value.trim().length < 3) {
      setSuggestions([]);
      return undefined;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const url = new URL(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(value)}.json`,
        );
        url.searchParams.set('access_token', MAPBOX_TOKEN);
        url.searchParams.set('autocomplete', 'true');
        url.searchParams.set('limit', '5');
        url.searchParams.set('types', 'address,place,poi');
        const res = await fetch(url.toString());
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const json = (await res.json()) as { features?: MapboxFeature[] };
        setSuggestions(Array.isArray(json.features) ? json.features.slice(0, 5) : []);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, tokenAvailable]);

  useEffect(() => {
    function onClickAway(e: MouseEvent) {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener('mousedown', onClickAway);
    return () => window.removeEventListener('mousedown', onClickAway);
  }, []);

  return (
    <div ref={wrapperRef} className={styles.addressWrapper}>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          onChange(id, e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder ?? 'Start typing a venue, neighborhood, or address'}
        disabled={disabled}
        className={styles.control}
        autoComplete="off"
      />
      {open && tokenAvailable && suggestions.length > 0 ? (
        <ul className={styles.addressSuggestionList}>
          {suggestions.map((f) => (
            <li
              key={f.id || f.place_name}
              className={styles.addressSuggestionItem}
              onMouseDown={(e) => {
                e.preventDefault();
                if (f.place_name) onChange(id, f.place_name);
                setOpen(false);
              }}
            >
              {f.place_name || f.text || 'Suggestion'}
            </li>
          ))}
        </ul>
      ) : null}
      {!tokenAvailable ? (
        <div className={styles.addressHint}>
          (Address suggestions inactive — set <code>VITE_MAPBOX_TOKEN</code> to enable
          autocomplete.)
        </div>
      ) : null}
    </div>
  );
}
