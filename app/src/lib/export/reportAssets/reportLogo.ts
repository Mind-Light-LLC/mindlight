import type { DocumentTheme, ReportAssetSnapshot, ReportMetadata } from '@features/artifacts';
import { fail, failedResult, sha256, toBase64 } from './binary';
import { imageDimensions, MAX_LOGO_BYTES } from './imageHeaders';
import type { AssetResult, CapturedBrandResult, VerifiedLogo } from './types';

async function decodeLogo(bytes: Uint8Array, mime: VerifiedLogo['mime']) {
  const blob = new Blob([new Uint8Array(bytes).buffer], { type: mime });
  if (typeof createImageBitmap === 'function') {
    const image = await createImageBitmap(blob, { imageOrientation: 'none' });
    try {
      return { width: image.width, height: image.height };
    } finally {
      image.close();
    }
  }
  if (typeof Image === 'undefined') throw new Error('No browser decoder');
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    const cleanup = () => {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
    };
    const timer = setTimeout(() => {
      cleanup();
      image.removeAttribute('src');
      reject(new Error('Decode timeout'));
    }, 10_000);
    image.onload = () => {
      cleanup();
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      cleanup();
      reject(new Error('Invalid image'));
    };
    image.src = `data:${mime};base64,${toBase64(bytes)}`;
  });
}

export async function verifyCapturedReportLogo(
  asset: ReportAssetSnapshot,
): Promise<AssetResult<VerifiedLogo>> {
  try {
    if (asset.state !== 'captured') {
      return {
        value: null,
        issues: [
          {
            code: asset.state === 'missing' ? 'LOGO_MISSING' : 'LOGO_UNRESOLVED',
            message:
              asset.state === 'missing'
                ? 'No logo is included in this report.'
                : 'Upload the logo to include it in this report.',
          },
        ],
      };
    }
    const encoded = asset.dataUrl;
    if (!encoded || !asset.sha256 || !/^[a-f0-9]{64}$/.test(asset.sha256)) {
      return fail('LOGO_INVALID', 'The saved logo is incomplete. Capture the logo again.');
    }
    if (encoded.length > Math.ceil(MAX_LOGO_BYTES / 3) * 4 + 23) {
      return fail('LOGO_SIZE', 'Use a PNG or JPEG logo no larger than 1 MiB.');
    }
    const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]*={0,2})$/.exec(encoded);
    if (!match || match[2].length % 4 !== 0)
      return fail('LOGO_INVALID', 'The saved logo encoding is invalid. Capture the logo again.');
    const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
    if (bytes.length > MAX_LOGO_BYTES)
      return fail('LOGO_SIZE', 'Use a PNG or JPEG logo no larger than 1 MiB.');
    if (!bytes.length || toBase64(bytes) !== match[2])
      return fail('LOGO_INVALID', 'The saved logo encoding is invalid. Capture the logo again.');
    const mime = match[1] as VerifiedLogo['mime'];
    const size = imageDimensions(bytes, mime);
    const digest = await sha256(bytes);
    if (digest !== asset.sha256)
      return fail(
        'LOGO_DIGEST',
        'The saved logo does not match its captured bytes. Capture the logo again.',
      );
    const decoded = await decodeLogo(bytes, mime);
    if (decoded.width !== size.width || decoded.height !== size.height) {
      return fail(
        'LOGO_DECODE',
        'The logo dimensions changed during decoding. Re-export and upload the logo.',
      );
    }
    return {
      value: Object.freeze({
        mime,
        sha256: digest,
        ...size,
        get bytes() {
          return bytes.slice();
        },
      }),
      issues: [],
    };
  } catch (error) {
    return failedResult(error, {
      code: 'LOGO_DECODE',
      message: 'The logo could not be decoded. Upload a valid PNG or JPEG.',
    });
  }
}

export async function captureReportBrand(
  theme: DocumentTheme,
  logo?: Blob | null,
): Promise<CapturedBrandResult> {
  const sourceUrl = theme.logoUrl || null;
  const brand: ReportMetadata['brand'] = {
    theme: Object.freeze({ ...theme, fontHeading: 'Liberation Sans', fontBody: 'Liberation Sans' }),
    logo: { state: sourceUrl ? 'unresolved' : 'missing', sourceUrl, sha256: null, dataUrl: null },
    fontStatus: 'fallback',
  };
  const issues: CapturedBrandResult['issues'] = [
    {
      code: 'FONT_FALLBACK',
      message: 'Reports use embedded Liberation Sans for consistent PDF and Word exports.',
    },
  ];
  if (!sourceUrl)
    return { brand: Object.freeze({ ...brand, logo: Object.freeze(brand.logo) }), issues };
  if (!logo)
    return {
      brand: Object.freeze({ ...brand, logo: Object.freeze(brand.logo) }),
      issues: [
        ...issues,
        {
          code: 'LOGO_UNRESOLVED',
          message: 'Upload the configured logo to include it in this report.',
        },
      ],
    };
  try {
    if (logo.size > MAX_LOGO_BYTES)
      fail('LOGO_SIZE', 'Use a PNG or JPEG logo no larger than 1 MiB.');
    if (logo.type !== 'image/png' && logo.type !== 'image/jpeg')
      fail('LOGO_TYPE', 'Upload a PNG or JPEG logo.');
    const bytes = new Uint8Array(await logo.arrayBuffer());
    const captured: ReportAssetSnapshot = {
      state: 'captured',
      sourceUrl,
      sha256: await sha256(bytes),
      dataUrl: `data:${logo.type};base64,${toBase64(bytes)}`,
    };
    const verified = await verifyCapturedReportLogo(captured);
    if (verified.value) brand.logo = Object.freeze(captured);
    issues.push(...verified.issues);
  } catch (error) {
    issues.push(
      ...failedResult(error, {
        code: 'LOGO_INVALID',
        message: 'The logo could not be captured. Upload a valid PNG or JPEG.',
      }).issues,
    );
  }
  return { brand: Object.freeze({ ...brand, logo: Object.freeze(brand.logo) }), issues };
}
