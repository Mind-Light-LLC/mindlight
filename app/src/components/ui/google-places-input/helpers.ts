export const FONT = "'Manrope', sans-serif";

// ── Google API loader (singleton) ───────────────────────────────────────
export const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_PLACES_API_KEY;
export const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

let googleLoadPromise = null;

export const loadGoogleMapsScript = () => {
  if (googleLoadPromise) return googleLoadPromise;

  if (window.google?.maps?.places) {
    googleLoadPromise = Promise.resolve();
    return googleLoadPromise;
  }

  googleLoadPromise = new Promise((resolve, reject) => {
    // Check if script is already on the page
    const existing = document.querySelector('script[src*="maps.googleapis.com"]');
    if (existing) {
      existing.addEventListener('load', resolve);
      existing.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&libraries=places&loading=async`;
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });

  return googleLoadPromise;
};

// ── Parse Google Place result into structured data ──────────────────────
interface PlaceAddressComponent {
  long: string;
  short: string;
}
type PlaceComponents = Record<string, PlaceAddressComponent>;

export const parsePlaceResult = (place) => {
  const components: PlaceComponents = {};
  (place.address_components || []).forEach((comp) => {
    comp.types.forEach((type) => {
      components[type] = { long: comp.long_name, short: comp.short_name };
    });
  });

  return {
    formatted_address: place.formatted_address || '',
    street_number: components.street_number?.long || '',
    route: components.route?.long || '',
    city:
      components.locality?.long ||
      components.sublocality_level_1?.long ||
      components.administrative_area_level_2?.long ||
      '',
    state: components.administrative_area_level_1?.long || '',
    state_code: components.administrative_area_level_1?.short || '',
    zip: components.postal_code?.long || '',
    country: components.country?.long || '',
    country_code: components.country?.short || '',
    lat: place.geometry?.location?.lat() || null,
    lng: place.geometry?.location?.lng() || null,
    place_id: place.place_id || '',
    name: place.name || '',
  };
};

// ── Fallback: Mapbox geocoding ──────────────────────────────────────────
/**
 * `countryCode` biases results toward one country. It is OPTIONAL and unset by
 * default: this request previously hardcoded `&country=us`, which excluded every
 * address outside the United States rather than merely ranking them lower, so no
 * non-US organization could enter its own address anywhere this input is used.
 */
export const mapboxGeocode = async (query, countryCode?: string) => {
  if (!MAPBOX_TOKEN || query.length < 2) return [];
  const scope =
    typeof countryCode === 'string' && countryCode.trim().length === 2
      ? `&country=${countryCode.trim().toLowerCase()}`
      : '';
  try {
    const res = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${MAPBOX_TOKEN}&types=address,place,locality,neighborhood,poi&limit=6&autocomplete=true${scope}`,
    );
    const data = await res.json();
    return (data.features || []).map((f) => {
      const ctx: {
        city?: string;
        state?: string;
        state_code?: string;
        zip?: string;
        country?: string;
      } = {};
      (f.context || []).forEach((c) => {
        if (c.id.startsWith('place')) ctx.city = c.text;
        if (c.id.startsWith('region')) {
          ctx.state = c.text;
          // Mapbox returns an ISO 3166-2 code like `US-CA` or `CA-ON`. Stripping
          // only the `US-` prefix left a Canadian province as "CA-ON" the moment
          // the geocoder stopped being pinned to the United States, so strip any
          // two-letter country prefix rather than one specific country's.
          ctx.state_code = c.short_code?.replace(/^[A-Za-z]{2}-/, '');
        }
        if (c.id.startsWith('postcode')) ctx.zip = c.text;
        if (c.id.startsWith('country')) ctx.country = c.text;
      });
      return {
        description: f.place_name,
        mapbox_id: f.id,
        structured: {
          formatted_address: f.place_name,
          city: ctx.city || f.text || '',
          state: ctx.state || '',
          state_code: ctx.state_code || '',
          zip: ctx.zip || '',
          country: ctx.country || 'United States',
          lat: f.center?.[1],
          lng: f.center?.[0],
          place_id: f.id,
          name: f.text || '',
          street_number: '',
          route: '',
        },
      };
    });
  } catch (err) {
    console.error('[GooglePlacesInput] Mapbox fallback error:', err); // pre-commit-guard-allow
    return [];
  }
};
