/**
 * Move inline `data:` images out of a campaign document and into storage.
 *
 * WHY THIS EXISTS. The editor inserts a pasted, dropped or chosen image as a
 * base64 `data:` URL, and the whole document is persisted verbatim into
 * `campaigns.document_content` (jsonb). `CAMPAIGN_SELECT` is `*`, so every
 * campaign list read in the workspace drags every embedded image back with it,
 * base64-inflated by a third. A handful of pasted screenshots turns a list
 * query into megabytes.
 *
 * WHERE IT RUNS. On save, not on insert. The three insert paths are ProseMirror
 * handlers at module scope with no org id and no async story, and giving a
 * rich-text editor upload placeholder states is a much larger change than this
 * problem justifies. Saving is the one choke point all three already funnel
 * through, and it is already async and already failure-aware.
 *
 * The editor keeps its `data:` copy for the rest of the authoring session, so
 * nothing about typing or the cursor changes; the DATABASE is what stops
 * carrying base64. `seen` makes that safe: autosave fires repeatedly over the
 * same unchanged content, and without the cache each pass would upload the same
 * bytes again.
 *
 * Fail-soft by design. An image that cannot be uploaded stays inline rather
 * than vanishing from the document: a bigger row is a far better outcome than a
 * hole in someone's fundraising appeal.
 */

const DATA_IMAGE_SRC = /src="(data:image\/([a-zA-Z0-9.+-]+);base64,([^"]+))"/g;

export interface ExternalizeResult {
  html: string;
  uploaded: number;
  failed: number;
}

/** Decode one base64 data URL into a File the upload contract accepts. */
export function dataUrlToFile(dataUrl: string, mime: string, name: string): File | null {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return null;
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], name, { type: mime });
  } catch {
    return null;
  }
}

/**
 * Replace every inline image in `html` with a stored URL.
 *
 * `upload` returns the stored URL, or null when the upload failed. `seen` is a
 * caller-owned cache keyed by the data URL, so repeated autosaves of unchanged
 * content upload once.
 */
export async function externalizeInlineImages(
  html: string,
  upload: (file: File) => Promise<string | null>,
  seen: Map<string, string>,
): Promise<ExternalizeResult> {
  const matches = [...html.matchAll(DATA_IMAGE_SRC)];
  if (matches.length === 0) return { html, uploaded: 0, failed: 0 };

  let out = html;
  let uploaded = 0;
  let failed = 0;

  for (const [, dataUrl, subtype] of matches) {
    const cached = seen.get(dataUrl);
    if (cached) {
      out = out.split(`src="${dataUrl}"`).join(`src="${cached}"`);
      continue;
    }

    const extension = subtype === 'jpeg' ? 'jpg' : subtype;
    const file = dataUrlToFile(dataUrl, `image/${subtype}`, `pasted-image.${extension}`);
    if (!file) {
      failed++;
      continue;
    }

    const url = await upload(file);
    if (!url) {
      failed++;
      continue;
    }

    seen.set(dataUrl, url);
    out = out.split(`src="${dataUrl}"`).join(`src="${url}"`);
    uploaded++;
  }

  return { html: out, uploaded, failed };
}
