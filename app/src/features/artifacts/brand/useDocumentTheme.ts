/**
 * @module features/artifacts/brand/useDocumentTheme
 *
 * Reads one org's stored brand and resolves it into the theme a document renders
 * in.
 *
 * Resolving at render time rather than at compose time is the decision this hook
 * embodies: an org that rebrands sees every document it has ever produced pick
 * up the new identity, and nothing about a stored doc tree has to be rewritten
 * to make that true.
 *
 * It never returns null. A document must render even when the brand read fails
 * or the org has set nothing, so a failed read falls through to the platform
 * defaults `resolveDocumentTheme` already supplies and the error is reported
 * alongside the theme rather than instead of it. A board report that refuses to
 * paint because a logo URL could not be fetched would be a worse outcome than
 * one that paints in the platform accent.
 */

import { useEffect, useState } from 'react';
import { orgBrandApi } from '@api';
import type { OrgAppearance } from './orgTheme';
import { resolveDocumentTheme, type DocumentTheme } from './documentTheme';

export interface DocumentThemeStatus {
  theme: DocumentTheme;
  loading: boolean;
  /** Non-null when the brand read failed. The theme is still usable. */
  error: unknown | null;
}

/**
 * @param nonprofitId the org whose brand to apply, or null before it is known.
 * @param orgNameHint a name to show while the read is in flight, so the masthead
 *                    does not flash empty on every open.
 */
export function useDocumentTheme(
  nonprofitId: string | null,
  orgNameHint = '',
): DocumentThemeStatus {
  const [status, setStatus] = useState<DocumentThemeStatus>(() => ({
    theme: resolveDocumentTheme({ orgName: orgNameHint }),
    loading: Boolean(nonprofitId),
    error: null,
  }));

  useEffect(() => {
    if (!nonprofitId) {
      setStatus({
        theme: resolveDocumentTheme({ orgName: orgNameHint }),
        loading: false,
        error: null,
      });
      return undefined;
    }
    // Guards against a resolved read for the PREVIOUS org painting over the
    // current one when the workspace is switched mid-flight.
    let live = true;
    setStatus((prev) => ({ ...prev, loading: true }));

    void orgBrandApi.get(nonprofitId).then(({ data, error }) => {
      if (!live) return;
      setStatus({
        theme: resolveDocumentTheme({
          orgName: data?.name || orgNameHint,
          logoUrl: data?.logoUrl ?? null,
          appearance: (data?.appearance ?? null) as OrgAppearance | null,
          themeColor: data?.themeColor ?? null,
        }),
        loading: false,
        error,
      });
    });

    return () => {
      live = false;
    };
  }, [nonprofitId, orgNameHint]);

  return status;
}
