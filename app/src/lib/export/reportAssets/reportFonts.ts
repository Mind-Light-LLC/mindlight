import regularUrl from './fonts/LiberationSans-Regular.ttf?url';
import boldUrl from './fonts/LiberationSans-Bold.ttf?url';
import italicUrl from './fonts/LiberationSans-Italic.ttf?url';
import boldItalicUrl from './fonts/LiberationSans-BoldItalic.ttf?url';
import { fail, failedResult, sha256 } from './binary';
import { readFontCmap } from './fontCmap';
import type { AssetResult, ReportFontFace, ReportFontSet, ReportFontStyle } from './types';

const files: Record<ReportFontStyle, { url: string; digest: string }> = {
  normal: {
    url: regularUrl,
    digest: 'f8ace1f892b2bd9dc1792ba7f097fa7588f84fed48321480e04de5390828221f',
  },
  bold: {
    url: boldUrl,
    digest: '361c61b82d575c5c35fd9157fda8b0194bcfcd0d88ea8521a4fb5dd53d33dddc',
  },
  italic: {
    url: italicUrl,
    digest: '832b4406dbef23628800d3aaad21048534ac84d7e3ad955be83b8172ed8ef512',
  },
  bolditalic: {
    url: boldItalicUrl,
    digest: 'a224075ac17495ad0a3af3bc0a419ac0704a8b3fd1095456201fb9b095fc281d',
  },
};
async function loadFace(style: ReportFontStyle, signal?: AbortSignal): Promise<ReportFontFace> {
  const response = await fetch(files[style].url, { signal, credentials: 'same-origin' });
  if (!response.ok)
    return fail(
      'FONT_LOAD',
      'A report font could not be loaded. Check your connection and retry the export.',
    );
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = await sha256(bytes);
  if (digest !== files[style].digest)
    return fail(
      'FONT_DIGEST',
      'A report font failed verification. Reload Mind Light before exporting.',
    );
  const cmap = readFontCmap(bytes);
  return Object.freeze({
    sha256: digest,
    cmap,
    get bytes() {
      return bytes.slice();
    },
  });
}
export async function loadReportFonts(signal?: AbortSignal): Promise<AssetResult<ReportFontSet>> {
  try {
    if (signal?.aborted) return fail('ASSET_ABORTED', 'The report export was cancelled.');
    const styles: ReportFontStyle[] = ['normal', 'bold', 'italic', 'bolditalic'];
    const results = await Promise.allSettled(styles.map((style) => loadFace(style, signal)));
    if (signal?.aborted) return fail('ASSET_ABORTED', 'The report export was cancelled.');
    const [normal, bold, italic, bolditalic] = results.map((result) => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    return {
      value: Object.freeze({
        family: 'Liberation Sans',
        faces: Object.freeze({ normal, bold, italic, bolditalic }),
      }),
      issues: [],
    };
  } catch (error) {
    return failedResult(error, {
      code: 'FONT_LOAD',
      message: 'The report fonts could not be loaded. Check your connection and retry the export.',
    });
  }
}
