import {
  validateFile,
  MAX_FILE_SIZE,
  MAX_RAW_IMAGE_SIZE,
  MAX_WORKSPACE_FILE_SIZE,
} from '@lib/uploadGuard';
import { classifyFolder, type Discipline } from '@lib/disciplines';
import { api } from '@api/client';
import { compressNonprofitLogo, compressOrganizationImage } from './nonprofitLogoCompress';
import { MAX_LOGO_SIZE } from './nonprofitLogoUpload';
import { storageApi } from './storage';
import { addWorkspaceFile } from './workspaceLibrary';

function slugifyFileName(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Which door a file came through. Required, so every upload surface declares
 * itself and an unrouted one is a type error rather than an anonymous row.
 */
export type UploadSource =
  | 'files_panel'
  | 'phil_chat'
  | 'compliance'
  | 'team_chat'
  | 'expense_receipt'
  | 'program_cover'
  | 'event_header'
  | 'event_asset'
  | 'grant_nofo'
  // A grant the org ALREADY SUBMITTED, uploaded to seed the Answer Library. Kept
  // distinct from grant_nofo: a notice of funding is not a submitted application,
  // and collapsing them would mislabel the library's provenance.
  | 'past_grant'
  // A staff resume, attached to the person it belongs to via sourceRecordId
  // (nonprofit_team.id). Grant applications routinely require them per named
  // key personnel, and the personnel section reads this door to tell a writer
  // which people are still missing one.
  | 'resume'
  // A document a funder demanded as an attachment to one application: the
  // determination letter, the audited financials, a letter of support. Attached
  // to the section that asked for it via sourceRecordId
  // (grant_application_sections.id). Kept distinct from grant_nofo and
  // past_grant: a notice of funding is what the funder sent us, a past grant is
  // one we already submitted, and this is a supporting document going out with
  // the one being written. Collapsing any two would mislabel the library.
  | 'grant_attachment'
  | 'importer'
  | 'onboarding'
  // The org's mark, uploaded from Settings or from the Discovery Map identity
  // panel. Renders on the public map and the logged-out profile, so it is a
  // public-media door.
  | 'org_logo'
  // The backdrop of the public org profile. Public by definition.
  | 'profile_background'
  // A photo of a lot in an auction catalog. Member-only today (RLS on
  // `event_auction_items` is `is_member_of_tenant` on every verb, and the
  // public event page carries no auction section), so it stays private and is
  // signed at render. If a public bidding page ever ships, this door moves.
  | 'auction_item'
  // An image embedded in a campaign document. Public bucket: the doc is
  // exported as a standalone HTML file that has to render outside the app.
  | 'campaign_document'
  // A photo of the people who do the work, filed under Team in the media
  // library. Public bucket: a staff or board photo is published material, and
  // the point of collecting them is to put them on the public profile.
  | 'team_photo'
  // The media library's Admin shelf: everything internal. THE ONLY MEDIA DOOR
  // THAT ACCEPTS VIDEO, and that is a property of the bucket rather than a
  // policy choice here: `nonprofit-public-media` allows jpeg/png/gif/webp and
  // nothing else, while `nonprofit-assets` allows video/mp4 and
  // video/quicktime. An uploaded film is therefore workspace-visible and
  // signed at render; a film for the PUBLIC profile is a YouTube or Vimeo
  // link, which is what the profile's film field takes.
  | 'admin_media'
  // Sent through a guest capture link by somebody with NO ACCOUNT: a volunteer
  // or a program lead standing in the room where the photograph was taken.
  //
  // It never goes through `uploadWorkspaceFile`, and it cannot: that function
  // writes `workspace_files` from the browser under the caller's own RLS, and a
  // guest has no RLS identity to write under. The whole path lives in the
  // `media-capture` Edge function, which decides everything against the token
  // and writes under the service role (`src/api/domains/mediaCapture.ts` is the
  // client half). The door is declared HERE anyway, because this union is what
  // the media library shelves by and what an org reads to answer "where did this
  // photo come from". A door that existed only in an Edge function would be a
  // photo with no provenance.
  //
  // PRIVATE, deliberately. It is absent from PUBLIC_DOOR_BUCKETS below, so it
  // resolves to `nonprofit-assets`: an anonymous caller must not be able to put
  // bytes at an anonymously-fetchable URL, and only the private bucket takes
  // video anyway. `source_record_id` carries the capture link's id.
  | 'guest_capture';

/**
 * The buckets. The public two are the application half of the privacy
 * boundary; their images-only mime allowlists are the storage half.
 */
export const PUBLIC_MEDIA_BUCKET = 'nonprofit-public-media';
const PUBLIC_LOGOS_BUCKET = 'nonprofit-logos';
const PRIVATE_ASSETS_BUCKET = 'nonprofit-assets';

/**
 * Doors whose images are rendered to ANONYMOUS visitors, mapped to the public
 * bucket each one belongs in. Anything absent here keeps the private
 * `nonprofit-assets` bucket and is re-signed at render.
 *
 * `org_logo` goes to `nonprofit-logos` rather than the general media bucket
 * because that bucket exists for exactly this column and `uploadNonprofitLogo`
 * (the Settings uploader writing the SAME `nonprofits.logo_url`) already uses
 * it. One column, one bucket: otherwise "where is this org's mark" has two
 * answers depending on which screen the person happened to use.
 */
const PUBLIC_DOOR_BUCKETS: ReadonlyMap<UploadSource, string> = new Map([
  ['event_header', PUBLIC_MEDIA_BUCKET],
  ['event_asset', PUBLIC_MEDIA_BUCKET],
  ['program_cover', PUBLIC_MEDIA_BUCKET],
  ['profile_background', PUBLIC_MEDIA_BUCKET],
  ['org_logo', PUBLIC_LOGOS_BUCKET],
  ['campaign_document', PUBLIC_MEDIA_BUCKET],
  ['team_photo', PUBLIC_MEDIA_BUCKET],
]);

/**
 * True when this door's images are rendered to anonymous visitors, and so must
 * live in a public bucket. The ONE source of truth for that question: a UI that
 * offers saved images for a public surface asks this rather than keeping its
 * own list, which is how the two halves drifted apart the first time.
 */
export function isPublicMediaDoor(source: UploadSource): boolean {
  return PUBLIC_DOOR_BUCKETS.has(source);
}

/** The bucket a door's images belong in. */
export function bucketForDoor(source: UploadSource): string {
  return PUBLIC_DOOR_BUCKETS.get(source) ?? PRIVATE_ASSETS_BUCKET;
}

export interface UploadWorkspaceFileInput {
  nonprofitId: string;
  file: File;
  /** The door. Required. */
  source: UploadSource;
  /** The profile uploading, when there is one. */
  uploadedBy?: string | null;
  /**
   * Discipline, ONLY when the caller genuinely knows it. A door that does not
   * know (a PDF dragged into chat) passes nothing, and the file is stored
   * unfiled and says so. Guessing here is the failure mode this whole contract
   * exists to prevent.
   */
  discipline?: Discipline | null;
  folder?: string | null;
  title?: string;
  sourceRecordId?: string | null;
}

export interface UploadWorkspaceFileResult {
  data: { id: string; storagePath: string; publicUrl: string } | null;
  error: { message: string } | null;
}

/**
 * The one upload contract every door in the product shares.
 *
 * Validates once (25MB private / 10MB public media, the blocked active-content
 * list), stores once at a path whose FIRST segment is the nonprofit id, which
 * is what `storage_object_nonprofit_id` resolves and therefore what makes RLS
 * admit both the write and the read: `<nonprofitId>/workspace/<uuid>_<slug>`
 * in the private bucket, `<nonprofitId>/media/<uuid>_<slug>` for the public
 * doors (PUBLIC_DOOR_BUCKETS above, which also names WHICH public bucket each
 * one uses). Files it honestly, and records it in `workspace_files` with the
 * bucket it actually landed in.
 *
 * It does NOT read the document. A file is stored, listed and previewable the
 * instant it lands; it becomes content-visible to Phil only if something
 * genuinely read it. The trigger on `workspace_files` enqueues it for the
 * knowledge indexer, whose `composeFileMetadataSentence` appends contents only
 * when the text was actually extracted and otherwise says "currently unfiled".
 * Those two states stay distinguishable in the data on purpose.
 */
export async function uploadWorkspaceFile(
  input: UploadWorkspaceFileInput,
): Promise<UploadWorkspaceFileResult> {
  const isPublicMedia = isPublicMediaDoor(input.source);
  const isImage = (input.file.type || '').toLowerCase().startsWith('image/');
  if (isPublicMedia && !isImage) {
    // The public buckets' mime allowlists would refuse this anyway; refuse it
    // here with a sentence instead of a storage-layer error string.
    return { data: null, error: { message: 'Only an image can go here.' } };
  }
  const bucketMaxSize =
    input.source === 'org_logo'
      ? MAX_LOGO_SIZE
      : isPublicMedia
        ? MAX_FILE_SIZE
        : MAX_WORKSPACE_FILE_SIZE;
  const rawValidationMaxSize = isPublicMedia ? MAX_RAW_IMAGE_SIZE : MAX_WORKSPACE_FILE_SIZE;
  const validation = validateFile(input.file, { maxSize: rawValidationMaxSize });
  if (!validation.valid) {
    return { data: null, error: { message: validation.reason ?? 'Invalid file.' } };
  }

  let preparedFile = input.file;
  if (isPublicMedia) {
    try {
      preparedFile =
        input.source === 'org_logo'
          ? await compressNonprofitLogo(input.file)
          : await compressOrganizationImage(input.file, bucketMaxSize);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not compress that image. Try a smaller file.';
      return { data: null, error: { message } };
    }
  }

  const sanitized = slugifyFileName(preparedFile.name || input.file.name || 'upload');
  const storageBucket = bucketForDoor(input.source);
  const storagePath = isPublicMedia
    ? `${input.nonprofitId}/media/${crypto.randomUUID()}_${sanitized}`
    : `${input.nonprofitId}/workspace/${crypto.randomUUID()}_${sanitized}`;
  const uploadOptions = {
    contentType: preparedFile.type || undefined,
    maxSize: bucketMaxSize,
    ...(isPublicMedia ? { skipImageRecompress: true } : {}),
  };
  const uploadResult = await storageApi.upload(
    storageBucket,
    storagePath,
    preparedFile,
    uploadOptions,
  );

  if (uploadResult.error || !uploadResult.url) {
    const message =
      uploadResult.error instanceof Error
        ? uploadResult.error.message
        : 'Upload failed. Please try again.';
    return { data: null, error: { message } };
  }

  const path =
    input.discipline != null
      ? classifyFolder({ explicit: input.discipline, explicitFolder: input.folder ?? undefined })
      : null;

  const recorded = await addWorkspaceFile({
    nonprofitId: input.nonprofitId,
    title: input.title?.trim() || input.file.name || 'Uploaded file',
    storageBucket,
    storagePath,
    publicUrl: uploadResult.url,
    mimeType: preparedFile.type || input.file.type || null,
    fileSizeBytes: preparedFile.size,
    discipline: path?.discipline ?? input.discipline ?? null,
    folder: path?.folder ?? input.folder ?? null,
    uploadedBy: input.uploadedBy ?? null,
    sourceSystem: input.source,
    sourceRecordId: input.sourceRecordId ?? null,
  });

  if (recorded.error || !recorded.data) {
    return { data: null, error: recorded.error ?? { message: 'Could not record the file.' } };
  }

  // An upload was invisible to the audit trail: `workspace_files` recorded WHAT
  // landed, and nothing recorded that a person put it there. Routed through the
  // `audit-logger` Edge function, which re-checks org membership server-side and
  // inserts via service_role, so a body-supplied nonprofit_id is never trusted.
  //
  // Fire and forget, to hold the fail-soft contract above: `auditLog` swallows
  // its own failures, and losing the audit row must never cost the user the file
  // they just uploaded.
  void api.auditLog({
    action: 'workspace_file_upload',
    nonprofit_id: input.nonprofitId,
    status: 'completed',
    metadata: {
      workspaceFileId: recorded.data.id,
      source: input.source,
      storageBucket,
      storagePath,
      fileName: preparedFile.name || input.file.name || null,
      mimeType: preparedFile.type || input.file.type || null,
      fileSizeBytes: preparedFile.size,
      discipline: path?.discipline ?? input.discipline ?? null,
      folder: path?.folder ?? input.folder ?? null,
      sourceRecordId: input.sourceRecordId ?? null,
    },
  });

  // Read the document, so Phil can answer FROM it and not merely know it exists.
  //
  // Placed here rather than at the Files panel deliberately: this function is
  // the one contract every door passes through, so ingest reaches chat
  // attachments, compliance uploads and importer rows too, and a new door gets
  // it for free instead of having to remember.
  //
  // Fire and forget, same reasoning as the audit call above. Extraction is a
  // best-effort enrichment; the file is stored, listed and previewable whether
  // or not it succeeds, and a failed ingest must never cost the user the upload.
  // The Edge function records its own outcome, including "could not read this",
  // so a silent failure here still leaves the file honestly un-extracted rather
  // than falsely indexed.
  void api.invoke('file-ingest', { workspaceFileId: recorded.data.id }).catch(() => undefined);

  return {
    data: { id: recorded.data.id, storagePath, publicUrl: uploadResult.url },
    error: null,
  };
}
