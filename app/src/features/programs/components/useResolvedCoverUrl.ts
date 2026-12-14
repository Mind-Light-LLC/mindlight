import { useEffect, useState } from 'react';
import { resolveNonprofitAssetUrl } from '@api';

/**
 * Turn a stored cover URL into one the browser can actually fetch.
 *
 * `nonprofit-assets` is a PRIVATE bucket. `uploadAsset` hands back a
 * public-form URL, which 403s, so every reader in the product signs it at
 * render time — every reader except the cover, which rendered the raw string
 * into an `<img>` and got the broken-image glyph. The card then fell back to
 * the brand ramp, which is why an uploaded photo looked like it had silently
 * failed in both the composer and the live preview at once.
 *
 * Nothing was caught because nothing ever wrote a cover: the only uploader
 * lived in `ProgramWizard`, mounted nowhere. Writing was broken (the RLS path
 * order), and so was reading.
 *
 * Returns the original string until signing resolves, so a value that needs no
 * signing (a data: URL from a local preview, an external URL) renders at once
 * and is never blocked on a round-trip.
 */
export function useResolvedCoverUrl(url: string | null | undefined): string | null {
  const [resolved, setResolved] = useState<string | null>(url ?? null);

  useEffect(() => {
    if (!url) {
      setResolved(null);
      return undefined;
    }
    setResolved(url);
    let active = true;
    void (async () => {
      try {
        const signed = await resolveNonprofitAssetUrl(url);
        if (active && signed) setResolved(signed);
      } catch {
        // Keep the original. A broken image is better than a blank band, and
        // the `onError` fallback below it still catches the failure.
      }
    })();
    return () => {
      active = false;
    };
  }, [url]);

  return resolved;
}
