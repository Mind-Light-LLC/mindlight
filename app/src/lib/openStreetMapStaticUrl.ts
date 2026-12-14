/**
 * No-SDK map preview (OpenStreetMap static image service). Use for simple lat/lng visualization
 * when interactive WebGL maps are not bundled.
 */
export function openStreetMapStaticImageUrl(
  lat: number,
  lng: number,
  opts?: { width?: number; height?: number; zoom?: number },
): string {
  const width = Math.min(Math.max(opts?.width ?? 600, 100), 1024);
  const height = Math.min(Math.max(opts?.height ?? 220, 80), 1024);
  const zoom = Math.min(Math.max(Math.round(opts?.zoom ?? 13), 1), 18);
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=${zoom}&size=${width}x${height}&markers=${lat},${lng},red-pushpin`;
}
