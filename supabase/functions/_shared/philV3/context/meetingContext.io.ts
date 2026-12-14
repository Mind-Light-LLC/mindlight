/**
 * Concurrent, fail-soft loader for recent meeting notes (Google Meet, Granola,
 * Wispr Flow, Otter, Fathom, Fireflies, Zoom AI, email drops, and synced Docs),
 * recent Team Chat messages, and upcoming grant/event deadlines.
 *
 * Strictly scoped to `nonprofitId`. Every read is fail-soft so an unavailable
 * table never blocks a Phil turn or a blueprint draft.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  buildMeetingContextSection,
  classifyMeetingNoteSource,
  EMPTY_MEETING_CONTEXT,
  extractMeetingSignals,
  labelForMeetingSource,
  type MeetingNoteRecord,
  type OrgMeetingContext,
  type TeamChatSignal,
  type UpcomingDeadlineSignal,
} from './meetingContext.ts';

interface WorkspaceFileRow {
  id: string;
  title: string | null;
  folder: string | null;
  source_system: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface WorkspaceExtractionRow {
  workspace_file_id: string;
  extracted_text: string | null;
  derived: Record<string, unknown> | null;
}

interface TeamMessageRow {
  id: string;
  content: string | null;
  created_at: string | null;
}

interface GrantDeadlineRow {
  title: string | null;
  grant_name: string | null;
  funder_name: string | null;
  deadline: string | null;
  amount_requested: number | string | null;
}

interface EventDeadlineRow {
  title: string | null;
  event_date: string | null;
  event_type: string | null;
  location: string | null;
}

async function settle<T>(read: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await read();
    return !error && Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

function formatRelative(iso: string | null, now: Date): string {
  if (!iso) return 'Recently';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Recently';
  const days = Math.max(0, Math.round((now.getTime() - ms) / 86_400_000));
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

function readDerivedDecisions(derived: Record<string, unknown> | null): string[] {
  if (!derived) return [];
  const raw = derived.keyDecisions ?? derived.decisions ?? derived.actionItems;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 180))
    .slice(0, 5);
}

export async function loadMeetingContext(
  db: SupabaseClient,
  scope: { nonprofitId: string; now?: Date },
): Promise<OrgMeetingContext> {
  const { nonprofitId } = scope;
  if (!nonprofitId) return EMPTY_MEETING_CONTEXT('');
  const now = scope.now ?? new Date();
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const ninetyDaysAhead = new Date(now.getTime() + 90 * 86_400_000).toISOString();
  const nowIso = now.toISOString();

  const [files, messages, grants, events] = await Promise.all([
    settle<WorkspaceFileRow>(() =>
      db
        .from('workspace_files')
        .select('id, title, folder, source_system, created_at, updated_at')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .limit(12),
    ),
    settle<TeamMessageRow>(() =>
      db
        .from('team_messages')
        .select('id, content, created_at')
        .eq('nonprofit_id', nonprofitId)
        .eq('is_system', false)
        .gte('created_at', fourteenDaysAgo)
        .order('created_at', { ascending: false })
        .limit(8),
    ),
    settle<GrantDeadlineRow>(() =>
      db
        .from('nonprofit_grants')
        .select('title, grant_name, funder_name, deadline, amount_requested')
        .eq('nonprofit_id', nonprofitId)
        .gte('deadline', nowIso)
        .lte('deadline', ninetyDaysAhead)
        .order('deadline', { ascending: true })
        .limit(5),
    ),
    settle<EventDeadlineRow>(() =>
      db
        .from('nonprofit_events')
        .select('title, event_date, event_type, location')
        .eq('nonprofit_id', nonprofitId)
        .gte('event_date', nowIso)
        .lte('event_date', ninetyDaysAhead)
        .order('event_date', { ascending: true })
        .limit(5),
    ),
  ]);

  const prioritizedFiles = files
    .map((f) => ({
      file: f,
      classified: classifyMeetingNoteSource({
        title: f.title,
        sourceSystem: f.source_system,
        folder: f.folder,
      }),
    }))
    .sort((a, b) => Number(b.classified.isMeetingNote) - Number(a.classified.isMeetingNote))
    .slice(0, 6);

  const fileIds = prioritizedFiles.map((p) => p.file.id).filter(Boolean);
  const extractions =
    fileIds.length > 0
      ? await settle<WorkspaceExtractionRow>(() =>
          db
            .from('workspace_file_extractions')
            .select('workspace_file_id, extracted_text, derived')
            .eq('nonprofit_id', nonprofitId)
            .in('workspace_file_id', fileIds)
            .eq('status', 'succeeded')
            .is('deleted_at', null),
        )
      : [];

  const extractionByFile = new Map(extractions.map((e) => [e.workspace_file_id, e]));

  const notes: MeetingNoteRecord[] = [];
  for (const { file, classified } of prioritizedFiles) {
    const ext = extractionByFile.get(file.id);
    const rawText = typeof ext?.extracted_text === 'string' ? ext.extracted_text : '';
    const extracted = extractMeetingSignals(rawText);
    const derivedDecisions = readDerivedDecisions(ext?.derived ?? null);
    const decisions = derivedDecisions.length > 0 ? derivedDecisions : extracted.decisions;
    if (!classified.isMeetingNote && !extracted.excerpt && decisions.length === 0) continue;

    notes.push({
      id: file.id,
      title: (file.title ?? 'Untitled note').trim(),
      sourceTool: classified.sourceTool,
      sourceLabel: labelForMeetingSource(classified.sourceTool),
      recordedAt: file.updated_at ?? file.created_at ?? nowIso,
      excerpt: extracted.excerpt || 'Synced workspace document',
      decisions,
    });
    if (notes.length >= 5) break;
  }

  const teamMessages: TeamChatSignal[] = messages
    .filter((m) => typeof m.content === 'string' && m.content.trim().length >= 8)
    .slice(0, 6)
    .map((m) => ({
      id: m.id,
      when: formatRelative(m.created_at, now),
      content: String(m.content).trim().replace(/\s+/g, ' ').slice(0, 180),
    }));

  const upcomingDeadlines: UpcomingDeadlineSignal[] = [
    ...grants
      .filter((g) => typeof g.deadline === 'string' && g.deadline.trim().length > 0)
      .map((g): UpcomingDeadlineSignal => {
        const title = (g.grant_name || g.title || g.funder_name || 'Grant deadline').trim();
        const amt = Number(g.amount_requested ?? 0);
        const detail = [
          g.funder_name && g.funder_name !== title ? g.funder_name.trim() : '',
          Number.isFinite(amt) && amt > 0 ? `$${Math.round(amt).toLocaleString('en-US')}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return { kind: 'grant', title, dateIso: String(g.deadline), detail };
      }),
    ...events
      .filter((e) => typeof e.event_date === 'string' && e.event_date.trim().length > 0)
      .map((e): UpcomingDeadlineSignal => ({
        kind: 'event',
        title: (e.title || 'Upcoming event').trim(),
        dateIso: String(e.event_date),
        detail: [e.event_type, e.location]
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .join(' · '),
      })),
  ].sort((a, b) => Date.parse(a.dateIso) - Date.parse(b.dateIso));

  const section = buildMeetingContextSection({
    nonprofitId,
    notes,
    teamMessages,
    upcomingDeadlines,
  });

  return {
    nonprofitId,
    notes,
    teamMessages,
    upcomingDeadlines,
    section,
  };
}

export interface PersistMeetingNoteInput {
  nonprofitId: string;
  userId?: string | null;
  title: string;
  sourceTool: string;
  content: string;
  meetingDate?: string | null;
  sourceRecordId?: string | null;
}

export interface PersistMeetingNoteResult {
  workspaceFileId: string;
  title: string;
  sourceTool: string;
  sourceLabel: string;
  decisions: string[];
  excerpt: string;
}

export async function persistMeetingNoteToContext(
  db: SupabaseClient,
  input: PersistMeetingNoteInput,
): Promise<PersistMeetingNoteResult> {
  const cleanedContent = input.content.trim();
  if (cleanedContent.length < 10) {
    throw new Error('Meeting notes content must be at least 10 characters');
  }
  const classified = classifyMeetingNoteSource({
    title: input.title,
    sourceSystem: input.sourceTool,
    snippet: cleanedContent.slice(0, 400),
    folder: 'Meeting Notes',
  });
  const sourceTool = classified.sourceTool;
  const sourceLabel = labelForMeetingSource(sourceTool);
  const title = input.title.trim() || `${sourceLabel} Notes`;
  const signals = extractMeetingSignals(cleanedContent);
  const nowIso = new Date().toISOString();
  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const storagePath = `meeting-notes/${input.nonprofitId}/${Date.now()}-${safeSlug || 'note'}.md`;

  const { data: fileRow, error: fileErr } = await db
    .from('workspace_files')
    .insert({
      nonprofit_id: input.nonprofitId,
      tenant_id: input.nonprofitId,
      title,
      storage_bucket: 'nonprofit-assets',
      storage_path: storagePath,
      mime_type: 'text/markdown',
      file_size_bytes: new TextEncoder().encode(cleanedContent).length,
      discipline: 'operations',
      folder: 'Meeting Notes',
      uploaded_by: input.userId ?? null,
      source_system: sourceTool,
      source_record_id: input.sourceRecordId ?? null,
    })
    .select('id')
    .single();

  if (fileErr || !fileRow?.id) {
    throw new Error(fileErr?.message || 'Failed to save meeting note file');
  }
  const workspaceFileId = String(fileRow.id);

  await db.from('workspace_file_extractions').insert({
    workspace_file_id: workspaceFileId,
    nonprofit_id: input.nonprofitId,
    tenant_id: input.nonprofitId,
    extraction_tier: 'text',
    status: 'succeeded',
    extracted_text: cleanedContent.slice(0, 40_000),
    extracted_chars: Math.min(cleanedContent.length, 40_000),
    truncated: cleanedContent.length > 40_000,
    derived: {
      sourceTool,
      sourceLabel,
      meetingDate: input.meetingDate ?? nowIso.slice(0, 10),
      keyDecisions: signals.decisions,
    },
  });

  const memorySummary =
    signals.decisions.length > 0
      ? `[${sourceLabel}] ${title}: ${signals.decisions.slice(0, 3).join('; ')}`
      : `[${sourceLabel}] ${title}: ${signals.excerpt}`;

  await db.from('phil_memory_entries').insert({
    nonprofit_id: input.nonprofitId,
    memory_type: 'working',
    scope: 'nonprofit',
    status: 'active',
    visibility: 'team',
    provided_or_inferred: 'provided',
    importance: 8,
    content: memorySummary.slice(0, 900),
    content_bytes: new TextEncoder().encode(memorySummary.slice(0, 900)).length,
    domain_tags: ['meeting_notes', sourceTool],
    source_refs: [{ kind: 'workspace_file', id: workspaceFileId, title, sourceTool }],
    structured_payload: {
      workspaceFileId,
      sourceTool,
      sourceLabel,
      meetingDate: input.meetingDate ?? nowIso.slice(0, 10),
      decisions: signals.decisions,
    },
  });

  return {
    workspaceFileId,
    title,
    sourceTool,
    sourceLabel,
    decisions: signals.decisions,
    excerpt: signals.excerpt,
  };
}
