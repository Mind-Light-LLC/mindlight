import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import {
  FONT,
  GOOGLE_MAPS_API_KEY,
  MAPBOX_TOKEN,
  loadGoogleMapsScript,
  parsePlaceResult,
  mapboxGeocode,
} from './google-places-input/helpers';
import PredictionsDropdown from './google-places-input/PredictionsDropdown';
import SelectedAddressPreview from './google-places-input/SelectedAddressPreview';

/**
 * ═════════════════════════════════════════════════════════════════════════
 *  GOOGLE PLACES INPUT — Drop-in address autocomplete powered by Google
 * ═════════════════════════════════════════════════════════════════════════
 *
 * THE SINGLE SOURCE OF TRUTH for address entry across the entire platform.
 * Uses Google Places Autocomplete (new) → falls back to Mapbox geocoding.
 *
 * Props:
 *   value          — current address string (controlled)
 *   onChange        — (address: string) => void
 *   onSelect        — (place: PlaceResult) => void  — fires with full structured data
 *   onCoords        — (lat: number, lng: number) => void  (fires with geocoded coords)
 *   placeholder     — input placeholder
 *   showMap         — boolean to show/hide map preview (default: true)
 *   compact         — boolean for a smaller, inline variant
 *   disabled        — boolean
 *   autoFocus       — boolean
 *
 * PlaceResult shape:
 * {
 *   formatted_address: string,
 *   street_number: string, route: string,
 *   city: string, state: string, state_code: string,
 *   zip: string, country: string,
 *   lat: number, lng: number,
 *   place_id: string,
 *   name: string,
 * }
 */

// ════════════════════════════════════════════════════════════════════════
// ██  MAIN COMPONENT  ██
// ════════════════════════════════════════════════════════════════════════
const GooglePlacesInput = ({
  value = '',
  onChange,
  onSelect,
  onCoords,
  placeholder = 'Search for an address or venue...',
  showMap = true,
  compact = false,
  disabled = false,
  autoFocus = false,
  style: wrapperStyle = {},
}) => {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [coords, setCoords] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [useGoogle, setUseGoogle] = useState(!!GOOGLE_MAPS_API_KEY);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const autocompleteService = useRef(null);
  const placesService = useRef(null);
  const sessionToken = useRef(null);

  // ── Load Google Maps script ──────────────────────────────────────────
  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY) {
      setUseGoogle(false);
      return;
    }
    loadGoogleMapsScript()
      .then(() => {
        autocompleteService.current = new window.google.maps.places.AutocompleteService();
        // We need a dummy div for PlacesService
        const div = document.createElement('div');
        placesService.current = new window.google.maps.places.PlacesService(div);
        sessionToken.current = new window.google.maps.places.AutocompleteSessionToken();
      })
      .catch((err) => {
        console.warn('[GooglePlacesInput] Failed to load Google Maps, using Mapbox fallback:', err);
        setUseGoogle(false);
      });
  }, []);

  // ── Close dropdown on click outside ──────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowResults(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ── Google autocomplete search ───────────────────────────────────────
  const searchGoogle = useCallback((input) => {
    if (!autocompleteService.current || input.length < 2) {
      setPredictions([]);
      setShowResults(false);
      return;
    }

    autocompleteService.current.getPlacePredictions(
      {
        input,
        sessionToken: sessionToken.current,
        componentRestrictions: { country: 'us' },
        types: ['geocode', 'establishment'],
      },
      (results, status) => {
        if (status === window.google.maps.places.PlacesServiceStatus.OK && results) {
          setPredictions(
            results.map((r) => ({
              description: r.description,
              place_id: r.place_id,
              structured: null,
            })),
          );
          setShowResults(true);
        } else {
          setPredictions([]);
        }
      },
    );
  }, []);

  // ── Mapbox fallback search ───────────────────────────────────────────
  const searchMapbox = useCallback(async (input) => {
    if (input.length < 2) {
      setPredictions([]);
      setShowResults(false);
      return;
    }
    const results = await mapboxGeocode(input);
    setPredictions(results);
    setShowResults(results.length > 0);
  }, []);

  // ── Debounced search ─────────────────────────────────────────────────
  const searchTimeoutRef = useRef(null);

  const handleInputChange = useCallback(
    (input) => {
      setQuery(input);
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

      if (input.length < 2) {
        setPredictions([]);
        setShowResults(false);
        return;
      }

      setLoading(true);
      searchTimeoutRef.current = setTimeout(() => {
        if (useGoogle) {
          searchGoogle(input);
        } else {
          searchMapbox(input);
        }
        setLoading(false);
      }, 200);
    },
    [useGoogle, searchGoogle, searchMapbox],
  );

  // ── Select a result ──────────────────────────────────────────────────
  const handleSelect = useCallback(
    (prediction) => {
      setShowResults(false);
      setQuery('');
      setLoading(true);

      if (useGoogle && prediction.place_id) {
        // Fetch full place details from Google
        placesService.current.getDetails(
          {
            placeId: prediction.place_id,
            fields: ['formatted_address', 'geometry', 'address_components', 'name', 'place_id'],
            sessionToken: sessionToken.current,
          },
          (place, status) => {
            setLoading(false);
            if (status === window.google.maps.places.PlacesServiceStatus.OK && place) {
              const parsed = parsePlaceResult(place);
              const lat = parsed.lat;
              const lng = parsed.lng;

              setCoords(lat && lng ? { lat, lng } : null);
              setMapLoaded(false);

              onChange?.(parsed.formatted_address);
              onSelect?.(parsed);
              if (lat && lng) onCoords?.(lat, lng);
            }
            // Refresh session token
            sessionToken.current = new window.google.maps.places.AutocompleteSessionToken();
          },
        );
      } else if (prediction.structured) {
        // Mapbox fallback — already has structured data
        const s = prediction.structured;
        setLoading(false);
        setCoords(s.lat && s.lng ? { lat: s.lat, lng: s.lng } : null);
        setMapLoaded(false);

        onChange?.(s.formatted_address);
        onSelect?.(s);
        if (s.lat && s.lng) onCoords?.(s.lat, s.lng);
      } else {
        setLoading(false);
      }
    },
    [useGoogle, onChange, onSelect, onCoords],
  );

  // ── Clear ────────────────────────────────────────────────────────────
  const clearSelection = () => {
    setCoords(null);
    setQuery('');
    setPredictions([]);
    onChange?.('');
    onSelect?.(null);
    onCoords?.(null, null);
    inputRef.current?.focus();
  };

  // ── Map preview URL ──────────────────────────────────────────────────
  const mapUrl =
    coords && MAPBOX_TOKEN
      ? `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/pin-l+D4AF37(${coords.lng},${coords.lat})/${coords.lng},${coords.lat},14,0/600x200@2x?access_token=${MAPBOX_TOKEN}`
      : null;

  return (
    <div ref={containerRef} style={{ position: 'relative', fontFamily: FONT, ...wrapperStyle }}>
      {/* ── Search Input ─────────────────────────────────────────── */}
      <div style={{ position: 'relative' }}>
        <Search
          size={compact ? 14 : 16}
          color="#D4AF37"
          style={{
            position: 'absolute',
            left: compact ? '10px' : '14px',
            top: '50%',
            transform: 'translateY(-50%)',
            opacity: 0.6,
            pointerEvents: 'none',
          }}
        />
        <input
          ref={inputRef}
          type="text"
          value={query || (!showResults ? value : query)}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => {
            if (query.length >= 2) setShowResults(true);
            if (value && !query) setQuery('');
          }}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          style={{
            width: '100%',
            padding: compact ? '0.6rem 2rem 0.6rem 2rem' : '0.85rem 2.5rem 0.85rem 2.5rem',
            borderRadius: compact ? '10px' : '14px',
            border: showResults
              ? '1.5px solid rgba(212,175,55,0.5)'
              : '1.5px solid rgba(0,0,0,0.08)',
            fontSize: compact ? '0.85rem' : '0.95rem',
            fontWeight: '500',
            color: '#1a1a1a',
            background: disabled ? 'rgba(0,0,0,0.03)' : '#f8f8f8',
            outline: 'none',
            fontFamily: FONT,
            transition: 'border-color 0.2s, box-shadow 0.2s',
            boxSizing: 'border-box',
            boxShadow: showResults ? '0 0 0 3px rgba(212,175,55,0.08)' : 'none',
          }}
        />
        {loading && (
          <Loader2
            size={14}
            color="#D4AF37"
            style={{
              position: 'absolute',
              right: value ? '32px' : '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              animation: 'spin 1s linear infinite',
            }}
          />
        )}
        {value && !disabled && (
          <button
            type="button"
            onClick={clearSelection}
            style={{
              position: 'absolute',
              right: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#999',
              display: 'flex',
              alignItems: 'center',
              padding: '2px',
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* ── Google / Mapbox branding ─────────────────────────────── */}
      {showResults && predictions.length > 0 && (
        <PredictionsDropdown
          predictions={predictions}
          query={query}
          useGoogle={useGoogle}
          onSelect={handleSelect}
        />
      )}

      {/* ── Selected Address + Map Preview ───────────────────────── */}
      {value && !showResults && showMap && !compact && (
        <SelectedAddressPreview
          value={value}
          coords={coords}
          mapUrl={mapUrl}
          mapLoaded={mapLoaded}
          setMapLoaded={setMapLoaded}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

export default GooglePlacesInput;
