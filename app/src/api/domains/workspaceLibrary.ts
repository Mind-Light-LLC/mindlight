import { api } from '../client';
import { resolveNonprofitAssetUrls } from './storage';
import {
  DISCIPLINES,
  DISCIPLINE_FOLDERS,
  DISCIPLINE_LABEL,
  classifyFolder,
  type Discipline,
} from '@lib/disciplines';

/**
 * The "workspace library": one list of everything a nonprofit has created or
 * uploaded, each item auto-filed into a discipline and folder by `classifyFolder`
 * (`@lib/disciplines`).
 *
 * It aggregates three sources, reading each directly under the user session (RLS
 * scopes all three to org membership): created `program_artifacts`, files attached
 * in Phil chats (`phil_context_assets`), and uploaded `workspace_files`. Gen-AI
 * `content_artifacts` can join later. Reads fail soft per source, so one failing
 * source never blanks the library, and nothing here reads tier, payment, or
 * partnership signals. The one write is `addWorkspaceFile`, a direct RLS-scoped
 * insert of an uploaded file's metadata (the caller uploads the bytes to storage).
 */

export type LibraryItemKind = 'program_artifact' | 'chat_upload' | 'workspace_file';

export interface LibraryItem {
  /** Stable, kind-prefixed id, unique across sources. */
  id: string;
  kind: LibraryItemKind;
  title: string;
  /** Resolved discipline, or null when the item could not be filed. */
  discipline: Discipline | null;
  /** Resolved folder id within the discipline, or null when unfiled. */
  folder: string | null;
  folderLabel: string | null;
  /** ISO creation timestamp, or null. */
  createdAt: string | null;
  /** A link to open or download the item, when one exists. */
  url: string | null;
  /** MIME type for uploaded files, else null. */
  mimeType: string | null;
  /** Byte size when known (uploaded files). */
  fileSizeBytes: number | null;
  /** True when the item can be opened or downloaded from storage. */
  previewable: boolean;
}

export interface LibraryItemsResult {
  data: LibraryItem[];
  error: { message: string } | null;
}

/** Minimal row shapes for the columns this domain selects. */
interface ProgramArtifactRow {
  id: string;
  title: string | null;
  artifact_type: string | null;
  created_at: string | null;
}
interface ContextAssetRow {
  id: string;
  file_name: string | null;
  mime_type: string | null;
  public_url: string | null;
  assistant_key: string | null;
  domain_tags: string[] | null;
  created_at: string | null;
  status: string | null;
}
interface WorkspaceFileRow {
  id: string;
  title: string | null;
  mime_type: string | null;
  public_url: string | null;
  discipline: string | null;
  folder: string | null;
  file_size_bytes: number | null;
  created_at: string | null;
}

/**
 * Structural views of the supabase query builder for the columns we touch. Two
 * localized casts (no `any`), uniform across sources.
 */
interface LibrarySelect {
  eq(column: string, value: string): LibrarySelect;
  is(column: string, value: null): LibrarySelect;
  order(
    column: string,
    options: { ascending: boolean },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
interface LibraryReadClient {
  from(table: string): { select(columns: string): LibrarySelect };
}
interface LibraryInsertClient {
  from(table: string): {
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

function isPreviewable(item: Pick<LibraryItem, 'url' | 'mimeType'>): boolean {
  return Boolean(item.url);
}

function toProgramArtifactItem(row: ProgramArtifactRow): LibraryItem {
  const path = classifyFolder({ artifactType: row.artifact_type });
  const base = {
    id: `program_artifact-${row.id}`,
    kind: 'program_artifact' as const,
    title: row.title?.trim() || 'Untitled artifact',
    discipline: path?.discipline ?? null,
    folder: path?.folder ?? null,
    folderLabel: path?.folderLabel ?? null,
    createdAt: row.created_at,
    url: null,
    mimeType: null,
    fileSizeBytes: null,
  };
  return { ...base, previewable: isPreviewable(base) };
}

function toContextAssetItem(row: ContextAssetRow): LibraryItem {
  const path = classifyFolder({ assistantKey: row.assistant_key, domainTags: row.domain_tags });
  const base = {
    id: `chat_upload-${row.id}`,
    kind: 'chat_upload' as const,
    title: row.file_name?.trim() || 'Uploaded file',
    discipline: path?.discipline ?? null,
    folder: path?.folder ?? null,
    folderLabel: path?.folderLabel ?? null,
    createdAt: row.created_at,
    url: row.public_url,
    mimeType: row.mime_type,
    fileSizeBytes: null,
  };
  return { ...base, previewable: isPreviewable(base) };
}

function toWorkspaceFileItem(row: WorkspaceFileRow): LibraryItem {
  const path = classifyFolder({ explicit: row.discipline, explicitFolder: row.folder });
  const base = {
    id: `workspace_file-${row.id}`,
    kind: 'workspace_file' as const,
    title: row.title?.trim() || 'Untitled file',
    discipline: path?.discipline ?? null,
    folder: path?.folder ?? null,
    folderLabel: path?.folderLabel ?? null,
    createdAt: row.created_at,
    url: row.public_url,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes ?? null,
  };
  return { ...base, previewable: isPreviewable(base) };
}

/**
 * Every library item for a nonprofit, newest first within each source, auto-filed
 * by discipline and folder. Empty (not an error) when there is no org id.
 */
export async function listLibraryItems(nonprofitId: string): Promise<LibraryItemsResult> {
  if (!nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as LibraryReadClient;
  const items: LibraryItem[] = [];
  let firstError: { message: string } | null = null;
  const noteError = (error: { message: string } | null) => {
    if (error && !firstError) firstError = error;
  };

  try {
    const res = await client
      .from('program_artifacts')
      .select('id, title, artifact_type, created_at')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (res.error) noteError(res.error);
    else
      for (const row of asRows<ProgramArtifactRow>(res.data))
        items.push(toProgramArtifactItem(row));
  } catch {
    // fail soft: a failing source never blanks the rest of the library
  }

  try {
    const res = await client
      .from('phil_context_assets')
      .select(
        'id, file_name, mime_type, public_url, assistant_key, domain_tags, created_at, status',
      )
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: false });
    if (res.error) noteError(res.error);
    else
      for (const row of asRows<ContextAssetRow>(res.data)) {
        if (row.status === 'failed') continue;
        items.push(toContextAssetItem(row));
      }
  } catch {
    // fail soft
  }

  try {
    const res = await client
      .from('workspace_files')
      .select('id, title, mime_type, public_url, discipline, folder, file_size_bytes, created_at')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (res.error) noteError(res.error);
    else for (const row of asRows<WorkspaceFileRow>(res.data)) items.push(toWorkspaceFileItem(row));
  } catch {
    // fail soft
  }

  // Rows persist public-form storage URLs from when nonprofit-assets was a
  // public bucket; it is private now, so swap each for a signed URL the
  // caller's session is allowed to fetch (one batched signing round-trip).
  try {
    const resolved = await resolveNonprofitAssetUrls(items.map((item) => item.url));
    for (let i = 0; i < items.length; i++) items[i].url = resolved[i];
  } catch {
    // fail soft: unresolved URLs degrade to broken previews, not a blank library
  }

  return { data: items, error: firstError };
}

export interface AddWorkspaceFileInput {
  nonprofitId: string;
  title: string;
  storagePath: string;
  storageBucket?: string;
  publicUrl?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  /** Discipline chosen at upload; the folder is resolved from it (and any explicit folder). */
  discipline?: Discipline | null;
  folder?: string | null;
  /** The profile that uploaded it. Nullable so a system writer can omit it. */
  uploadedBy?: string | null;
  /** Which door the file came through, e.g. 'phil_chat'. Stored on source_system. */
  sourceSystem?: string | null;
  /** The record this file belongs to, when the door knows one. */
  sourceRecordId?: string | null;
}

export interface AddWorkspaceFileResult {
  data: { id: string } | null;
  error: { message: string } | null;
}

function asInsertedId(data: unknown): { id: string } | null {
  if (data && typeof data === 'object' && 'id' in data) {
    const id = (data as { id: unknown }).id;
    if (typeof id === 'string') return { id };
  }
  return null;
}

/**
 * Record an uploaded file's metadata under the org, auto-resolving its folder from
 * the chosen discipline. The caller uploads the bytes to storage first and passes
 * the resulting path and url. RLS scopes the insert to org members.
 */
export async function addWorkspaceFile(
  input: AddWorkspaceFileInput,
): Promise<AddWorkspaceFileResult> {
  if (!input.nonprofitId || !input.storagePath) {
    return { data: null, error: { message: 'A file and an organization are required.' } };
  }
  const path =
    input.discipline != null
      ? classifyFolder({ explicit: input.discipline, explicitFolder: input.folder ?? undefined })
      : null;
  const client = api.supabase as unknown as LibraryInsertClient;
  const res = await client
    .from('workspace_files')
    .insert({
      nonprofit_id: input.nonprofitId,
      title: input.title.trim() || 'Untitled file',
      storage_bucket: input.storageBucket ?? 'nonprofit-assets',
      storage_path: input.storagePath,
      public_url: input.publicUrl ?? null,
      mime_type: input.mimeType ?? null,
      file_size_bytes: input.fileSizeBytes ?? null,
      discipline: path?.discipline ?? null,
      folder: path?.folder ?? null,
      uploaded_by: input.uploadedBy ?? null,
      source_system: input.sourceSystem ?? null,
      source_record_id: input.sourceRecordId ?? null,
    })
    .select('id')
    .single();
  return { data: asInsertedId(res.data), error: res.error };
}

/** A folder with the items filed into it. */
export interface LibraryFolderGroup {
  folder: string;
  folderLabel: string;
  items: LibraryItem[];
}
/** A discipline with its non-empty folders, in canonical order. */
export interface LibraryDisciplineGroup {
  discipline: Discipline;
  label: string;
  folders: LibraryFolderGroup[];
}
/** The library shaped into the discipline-then-folder tree the UI renders. */
export interface GroupedLibrary {
  disciplines: LibraryDisciplineGroup[];
  /** Items that could not be auto-filed; the UI can prompt for a discipline. */
  unfiled: LibraryItem[];
}

/**
 * Pure shaping of a flat library list into the discipline-then-folder tree, in the
 * canonical discipline and folder order, omitting empty folders and disciplines.
 * Items with no discipline collect under `unfiled`.
 */
export function groupLibraryItems(items: LibraryItem[]): GroupedLibrary {
  const unfiled: LibraryItem[] = [];
  const byDiscipline = new Map<Discipline, Map<string, LibraryItem[]>>();

  for (const item of items) {
    if (!item.discipline || !item.folder) {
      unfiled.push(item);
      continue;
    }
    let folders = byDiscipline.get(item.discipline);
    if (!folders) {
      folders = new Map<string, LibraryItem[]>();
      byDiscipline.set(item.discipline, folders);
    }
    const bucket = folders.get(item.folder);
    if (bucket) bucket.push(item);
    else folders.set(item.folder, [item]);
  }

  const disciplines: LibraryDisciplineGroup[] = [];
  for (const discipline of DISCIPLINES) {
    const folders = byDiscipline.get(discipline);
    if (!folders) continue;
    const folderGroups: LibraryFolderGroup[] = [];
    for (const def of DISCIPLINE_FOLDERS[discipline]) {
      const bucket = folders.get(def.id);
      if (bucket && bucket.length > 0) {
        folderGroups.push({ folder: def.id, folderLabel: def.label, items: bucket });
      }
    }
    if (folderGroups.length > 0) {
      disciplines.push({ discipline, label: DISCIPLINE_LABEL[discipline], folders: folderGroups });
    }
  }

  return { disciplines, unfiled };
}
