/**
 * Optimistic persona-pill cache.
 *
 * The signed-in nav pill ("My dashboard" / "Funding desk" / "My giving") can
 * only resolve after a serialized session -> profile -> workspace-access chain
 * completes, so on a cold load it appears late. We persist the last-known pill
 * target (keyed by user id) and repaint it immediately on the next load while
 * the live chain revalidates in the background. The user-id key means a stale
 * entry is never shown to a different (or signed-out) user.
 */
import type { PersonaCta } from './personaNavigation';

const KEY = 'ml.personaPill.v1';

type CachedPill = { userId: string; href: string; label: string };

export function readCachedPersonaPill(
  userId: string | null | undefined,
): { href: string; label: string } | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPill;
    if (parsed?.userId !== userId || !parsed.href || !parsed.label) return null;
    return { href: parsed.href, label: parsed.label };
  } catch {
    return null;
  }
}

export function writeCachedPersonaPill(userId: string | null | undefined, cta: PersonaCta): void {
  if (!userId || typeof window === 'undefined') return;
  // Only a resolved `link` primary is a real pill worth caching; loading and
  // signed-out states (scroll / openAuth) must never be persisted.
  if (cta.primaryAction !== 'link' || !cta.primaryHref) return;
  try {
    const payload: CachedPill = {
      userId,
      href: cta.primaryHref,
      label: cta.primaryCompactLabel ?? cta.primaryLabel,
    };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private-mode write failures — the pill still resolves live.
  }
}
