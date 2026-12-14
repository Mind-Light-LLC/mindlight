/**
 * Phase 9 — approximate geographic centroids for the 50 US states + DC.
 * Used by the zoom dial when the user's exact location isn't available
 * (geolocation denied / unsupported) and they fall back to picking a state.
 *
 * Coordinates are [longitude, latitude] (Mapbox order).
 */
export interface StateCenter {
  code: string;
  name: string;
  center: [number, number];
}

export const US_STATE_CENTERS: StateCenter[] = [
  { code: 'AL', name: 'Alabama', center: [-86.79113, 32.806671] },
  { code: 'AK', name: 'Alaska', center: [-152.404419, 61.370716] },
  { code: 'AZ', name: 'Arizona', center: [-111.431221, 33.729759] },
  { code: 'AR', name: 'Arkansas', center: [-92.373123, 34.969704] },
  { code: 'CA', name: 'California', center: [-119.681564, 36.116203] },
  { code: 'CO', name: 'Colorado', center: [-105.311104, 39.059811] },
  { code: 'CT', name: 'Connecticut', center: [-72.755371, 41.597782] },
  { code: 'DE', name: 'Delaware', center: [-75.507141, 39.318523] },
  { code: 'DC', name: 'District of Columbia', center: [-77.026817, 38.897438] },
  { code: 'FL', name: 'Florida', center: [-81.686783, 27.766279] },
  { code: 'GA', name: 'Georgia', center: [-83.643074, 33.040619] },
  { code: 'HI', name: 'Hawaii', center: [-157.498337, 21.094318] },
  { code: 'ID', name: 'Idaho', center: [-114.478828, 44.240459] },
  { code: 'IL', name: 'Illinois', center: [-88.986137, 40.349457] },
  { code: 'IN', name: 'Indiana', center: [-86.258278, 39.849426] },
  { code: 'IA', name: 'Iowa', center: [-93.210526, 42.011539] },
  { code: 'KS', name: 'Kansas', center: [-96.726486, 38.5266] },
  { code: 'KY', name: 'Kentucky', center: [-84.670067, 37.66814] },
  { code: 'LA', name: 'Louisiana', center: [-91.867805, 31.169546] },
  { code: 'ME', name: 'Maine', center: [-69.381927, 44.693947] },
  { code: 'MD', name: 'Maryland', center: [-76.802101, 39.063946] },
  { code: 'MA', name: 'Massachusetts', center: [-71.530106, 42.230171] },
  { code: 'MI', name: 'Michigan', center: [-84.536095, 43.326618] },
  { code: 'MN', name: 'Minnesota', center: [-93.900192, 45.694454] },
  { code: 'MS', name: 'Mississippi', center: [-89.678696, 32.741646] },
  { code: 'MO', name: 'Missouri', center: [-92.288368, 38.456085] },
  { code: 'MT', name: 'Montana', center: [-110.454353, 46.921925] },
  { code: 'NE', name: 'Nebraska', center: [-98.268082, 41.12537] },
  { code: 'NV', name: 'Nevada', center: [-117.055374, 38.313515] },
  { code: 'NH', name: 'New Hampshire', center: [-71.563896, 43.452492] },
  { code: 'NJ', name: 'New Jersey', center: [-74.521011, 40.298904] },
  { code: 'NM', name: 'New Mexico', center: [-106.248482, 34.840515] },
  { code: 'NY', name: 'New York', center: [-74.948051, 42.165726] },
  { code: 'NC', name: 'North Carolina', center: [-79.806419, 35.630066] },
  { code: 'ND', name: 'North Dakota', center: [-99.784012, 47.528912] },
  { code: 'OH', name: 'Ohio', center: [-82.764915, 40.388783] },
  { code: 'OK', name: 'Oklahoma', center: [-96.928917, 35.565342] },
  { code: 'OR', name: 'Oregon', center: [-122.070938, 44.572021] },
  { code: 'PA', name: 'Pennsylvania', center: [-77.209755, 40.590752] },
  { code: 'RI', name: 'Rhode Island', center: [-71.51178, 41.680893] },
  { code: 'SC', name: 'South Carolina', center: [-80.945007, 33.856892] },
  { code: 'SD', name: 'South Dakota', center: [-99.438828, 44.299782] },
  { code: 'TN', name: 'Tennessee', center: [-86.692345, 35.747845] },
  { code: 'TX', name: 'Texas', center: [-97.563461, 31.054487] },
  { code: 'UT', name: 'Utah', center: [-111.862434, 40.150032] },
  { code: 'VT', name: 'Vermont', center: [-72.710686, 44.045876] },
  { code: 'VA', name: 'Virginia', center: [-78.169968, 37.769337] },
  { code: 'WA', name: 'Washington', center: [-121.490494, 47.400902] },
  { code: 'WV', name: 'West Virginia', center: [-80.954453, 38.491226] },
  { code: 'WI', name: 'Wisconsin', center: [-89.616508, 44.268543] },
  { code: 'WY', name: 'Wyoming', center: [-107.30249, 42.755966] },
];

/** Continental US center, used as the National-tier default. */
export const US_CENTER: [number, number] = [-95.0, 39.5];

/** Globe-default center (slightly biased toward where partner data lives). */
export const GLOBE_CENTER: [number, number] = [-30, 25];
