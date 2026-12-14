import { prettifyPhilToolSlug } from '../hooks/philJobStreamMerge';

/**
 * Title for a row in PhilToolsHandoffsBlock — matches v2 trace `name` and legacy `label` / `toolId`.
 */
export function resolveHandoffRowTitle(
  entry: Record<string, unknown>,
  emptyFallback: string,
): string {
  const label = typeof entry.label === 'string' ? entry.label.trim() : '';
  if (label.length > 0) return label;

  const pick =
    (typeof entry.name === 'string' && entry.name.trim()) ||
    (typeof entry.toolName === 'string' && entry.toolName.trim()) ||
    (typeof entry.slug === 'string' && entry.slug.trim()) ||
    (typeof entry.toolId === 'string' && entry.toolId.trim()) ||
    '';

  if (pick.length > 0) return prettifyPhilToolSlug(pick);
  return emptyFallback;
}
