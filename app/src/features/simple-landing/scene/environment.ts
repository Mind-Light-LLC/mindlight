/**
 * Local environment for the landing scene: where the visitor roughly is,
 * where their sun is, and what their weather is doing. Coordinates come from
 * the browser timezone (no geolocation prompt); weather from Open-Meteo
 * (free, keyless, CORS-enabled). Everything fails soft to a clear mild day.
 */

export type WeatherKind = 'clear' | 'clouds' | 'overcast' | 'fog' | 'rain' | 'snow' | 'storm';

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface SunPosition {
  elevationDeg: number;
  azimuthDeg: number;
}

export interface WeatherSnapshot {
  kind: WeatherKind;
  /** 0..1 */
  cloudCover: number;
  /** m/s at 10m */
  windSpeed: number;
}

/** Major-city anchors for common IANA zones; keeps latitude honest without geolocation. */
const TZ_COORDS: Record<string, [number, number]> = {
  'America/Los_Angeles': [34.05, -118.24],
  'America/Vancouver': [49.28, -123.12],
  'America/Phoenix': [33.45, -112.07],
  'America/Denver': [39.74, -104.99],
  'America/Chicago': [41.88, -87.63],
  'America/Mexico_City': [19.43, -99.13],
  'America/New_York': [40.71, -74.01],
  'America/Toronto': [43.65, -79.38],
  'America/Sao_Paulo': [-23.55, -46.63],
  'Europe/London': [51.51, -0.13],
  'Europe/Paris': [48.86, 2.35],
  'Europe/Berlin': [52.52, 13.4],
  'Europe/Amsterdam': [52.37, 4.9],
  'Europe/Madrid': [40.42, -3.7],
  'Europe/Rome': [41.9, 12.5],
  'Europe/Moscow': [55.76, 37.62],
  'Africa/Lagos': [6.52, 3.38],
  'Africa/Johannesburg': [-26.2, 28.05],
  'Asia/Dubai': [25.2, 55.27],
  'Asia/Kolkata': [19.08, 72.88],
  'Asia/Shanghai': [31.23, 121.47],
  'Asia/Hong_Kong': [22.32, 114.17],
  'Asia/Singapore': [1.35, 103.82],
  'Asia/Tokyo': [35.68, 139.69],
  'Asia/Seoul': [37.57, 126.98],
  'Australia/Sydney': [-33.87, 151.21],
  'Australia/Melbourne': [-37.81, 144.96],
  'Pacific/Auckland': [-36.85, 174.76],
};

export function resolveLocalCoords(now: Date = new Date()): GeoPoint {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    tz = '';
  }
  const hit = TZ_COORDS[tz];
  if (hit) return { lat: hit[0], lon: hit[1] };
  // Rough longitude from the UTC offset (15 deg per hour), temperate default latitude.
  const offsetMin = -now.getTimezoneOffset();
  return { lat: 35, lon: Math.max(-180, Math.min(180, offsetMin / 4)) };
}

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

/** Sun elevation/azimuth for a moment and place (SunCalc's algorithm, trimmed). */
export function solarPosition(date: Date, point: GeoPoint): SunPosition {
  const d = date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * d);
  const center =
    RAD *
    (1.9148 * Math.sin(meanAnomaly) +
      0.02 * Math.sin(2 * meanAnomaly) +
      0.0003 * Math.sin(3 * meanAnomaly));
  const eclipticLon = meanAnomaly + center + RAD * 102.9372 + Math.PI;
  const declination = Math.asin(Math.sin(OBLIQUITY) * Math.sin(eclipticLon));
  const rightAscension = Math.atan2(
    Math.cos(OBLIQUITY) * Math.sin(eclipticLon),
    Math.cos(eclipticLon),
  );
  const siderealTime = RAD * (280.16 + 360.9856235 * d) + RAD * point.lon;
  const hourAngle = siderealTime - rightAscension;
  const phi = RAD * point.lat;
  const elevation = Math.asin(
    Math.sin(phi) * Math.sin(declination) +
      Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
  );
  const azimuth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
  );
  return { elevationDeg: elevation / RAD, azimuthDeg: azimuth / RAD + 180 };
}

/** WMO weather interpretation codes -> coarse scene weather. */
export function mapWeatherCode(code: number): WeatherKind {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2) return 'clouds';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  return 'clouds';
}

/** Real keepers light early: low sun, or any weather that kills visibility. */
export function deriveLampOn(sun: SunPosition, weather: WeatherSnapshot): boolean {
  if (sun.elevationDeg < 6) return true;
  if (
    weather.kind === 'fog' ||
    weather.kind === 'rain' ||
    weather.kind === 'snow' ||
    weather.kind === 'storm'
  ) {
    return true;
  }
  return weather.cloudCover > 0.85;
}
