import { useEffect, useState } from 'react';
import { resolveNonprofitAssetUrl } from '@api';

/**
 * Resolve a stored nonprofit-assets URL to a signed URL the current session
 * can fetch (the bucket is private; see src/api/domains/storage.ts). Returns
 * the input unchanged for non-bucket URLs and while resolution is in flight,
 * so callers can bind it straight to src/href.
 */
export function useSignedAssetUrl(url: string | null | undefined): string | null {
  const [resolved, setResolved] = useState<string | null>(url ?? null);

  useEffect(() => {
    let alive = true;
    setResolved(url ?? null);
    if (!url) return undefined;
    resolveNonprofitAssetUrl(url).then((signed) => {
      if (alive && signed) setResolved(signed);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  return resolved;
}
