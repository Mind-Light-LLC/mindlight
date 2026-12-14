/**
 * The workspace logo upload contract.
 *
 * PUBLIC bucket on purpose. The logo renders on the public discovery map and the
 * logged-out org profile, so it cannot live in the private `nonprofit-assets`
 * bucket behind expiring signed URLs. Write access is scoped by the storage
 * policies in 20260805164137_nonprofit_logos_storage_policies.sql, which mirror
 * the `nonprofit-assets` predicates: the path's first segment IS the owning org
 * (`storage_object_nonprofit_id`), and the caller must hold a document
 * management capability (`can_manage_storage_for_nonprofit`).
 *
 * SVG is refused upstream by `BLOCKED_UPLOAD_TYPES` in the api client, which
 * matters more here than elsewhere: this bucket is world-readable, so an SVG
 * would be stored XSS served from our own origin.
 *
 * High-resolution raster files (up to 50 MB) are automatically normalized and
 * compressed client-side to a clean static PNG or JPEG under 1 MiB before upload
 * so they satisfy both the 5 MB `nonprofit-logos` bucket ceiling and the 1 MiB
 * report-letterhead ceiling on the first try.
 */
import { MAX_RAW_IMAGE_SIZE, validateImageFile } from '@lib/uploadGuard';
import { api } from '@api/client';
import { compressNonprofitLogo } from './nonprofitLogoCompress';
import { updateNonprofit } from './nonprofits';

const NONPROFIT_LOGOS_BUCKET = 'nonprofit-logos';

/** Bucket storage ceiling (5MB) on `nonprofit-logos`. */
export const MAX_LOGO_SIZE = 5 * 1024 * 1024;

export interface UploadNonprofitLogoInput {
  nonprofitId: string;
  file: File;
}

export interface UploadNonprofitLogoResult {
  data: { logoUrl: string; storagePath: string } | null;
  error: { message: string } | null;
}

function extensionFor(file: File): string {
  const fromType = file.type.split('/')[1];
  if (fromType) return fromType === 'jpeg' ? 'jpg' : fromType;
  const fromName = file.name.split('.').pop();
  return fromName && /^[a-z0-9]{1,5}$/i.test(fromName) ? fromName.toLowerCase() : 'png';
}

/**
 * Normalize/compress a logo, upload it, and point the org at it.
 *
 * The storage write and the `logo_url` write are two steps and the second can
 * fail on its own; when it does we report the failure rather than returning a
 * URL nothing points at, because a silent success there is how an org ends up
 * believing it has a logo that no surface reads.
 */
export async function uploadNonprofitLogo(
  input: UploadNonprofitLogoInput,
): Promise<UploadNonprofitLogoResult> {
  if (!input.nonprofitId?.trim()) {
    return { data: null, error: { message: 'A workspace is required to upload a logo.' } };
  }

  const validation = validateImageFile(input.file, { maxSize: MAX_RAW_IMAGE_SIZE });
  if (!validation.valid) {
    return { data: null, error: { message: validation.reason ?? 'Choose a PNG, JPG or WebP.' } };
  }

  let preparedFile: File;
  try {
    preparedFile = await compressNonprofitLogo(input.file);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Could not compress that logo image. Try a smaller PNG or JPG.';
    return { data: null, error: { message } };
  }

  const storagePath = `${input.nonprofitId}/logo_${crypto.randomUUID()}.${extensionFor(preparedFile)}`;
  const uploaded = await api.upload(NONPROFIT_LOGOS_BUCKET, storagePath, preparedFile, {
    maxSize: MAX_LOGO_SIZE,
    contentType: preparedFile.type || undefined,
    skipImageRecompress: true,
    upsert: false,
  });

  if (uploaded.error || !uploaded.url) {
    const message =
      uploaded.error instanceof Error
        ? uploaded.error.message
        : 'Could not upload that logo. Please try again.';
    return { data: null, error: { message } };
  }

  const { error: updateError } = await updateNonprofit(input.nonprofitId, {
    logo_url: uploaded.url,
  });
  if (updateError) {
    return {
      data: null,
      error: { message: 'The image uploaded but the organization could not be updated.' },
    };
  }

  // Fire and forget, matching the workspace-file upload door: the audit row is
  // provenance, and losing it must never cost the user the logo they just set.
  void api.auditLog({
    action: 'nonprofit_logo_upload',
    nonprofit_id: input.nonprofitId,
    status: 'completed',
    metadata: {
      storagePath,
      fileName: preparedFile.name || input.file.name || null,
      mimeType: preparedFile.type || input.file.type || null,
      fileSizeBytes: preparedFile.size,
      originalFileSizeBytes: input.file.size,
    },
  });

  return { data: { logoUrl: uploaded.url, storagePath }, error: null };
}
