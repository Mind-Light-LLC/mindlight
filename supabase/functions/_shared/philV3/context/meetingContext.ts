/**
 * Pure meeting-notes classification, signal extraction, and Phil turn-context
 * formatting for Google Meet, Granola, Wispr Flow, Otter, Fathom, Fireflies,
 * Zoom AI Companion, and uploaded/pasted meeting minutes.
 *
 * Pure: zero I/O, zero `any`, no em dashes.
 */
import type { ContextSection } from './compiler.ts';

export type MeetingNoteSourceTool =
  | 'google_meet'
  | 'granola'
  | 'wispr'
  | 'otter'
  | 'fathom'
  | 'fireflies'
  | 'zoom_ai'
  | 'google_docs'
  | 'gmail'
  | 'manual';

export interface MeetingNoteRecord {
  id: string;
  title: string;
  sourceTool: MeetingNoteSourceTool;
  sourceLabel: string;
  recordedAt: string;
  excerpt: string;
  decisions: string[];
}

export interface TeamChatSignal {
  id: string;
  when: string;
  content: string;
}

export interface UpcomingDeadlineSignal {
  kind: 'grant' | 'event';
  title: string;
  dateIso: string;
  detail: string;
}

export interface OrgMeetingContext {
  nonprofitId: string;
  notes: MeetingNoteRecord[];
  teamMessages: TeamChatSignal[];
  upcomingDeadlines: UpcomingDeadlineSignal[];
  section: ContextSection | null;
}

export const EMPTY_MEETING_CONTEXT = (nonprofitId: string): OrgMeetingContext => ({
  nonprofitId,
  notes: [],
  teamMessages: [],
  upcomingDeadlines: [],
  section: null,
});

const SOURCE_LABELS: Record<MeetingNoteSourceTool, string> = {
  google_meet: 'Google Meet',
  granola: 'Granola',
  wispr: 'Wispr Flow',
  otter: 'Otter.ai',
  fathom: 'Fathom',
  fireflies: 'Fireflies',
  zoom_ai: 'Zoom AI',
  google_docs: 'Google Docs',
  gmail: 'Gmail',
  manual: 'Meeting notes',
};

export function labelForMeetingSource(tool: MeetingNoteSourceTool): string {
  return SOURCE_LABELS[tool] ?? 'Meeting notes';
}

export function normalizeMeetingSourceTool(raw: unknown): MeetingNoteSourceTool {
  if (typeof raw !== 'string') return 'manual';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (cleaned === 'google_meet' || cleaned === 'meet' || cleaned === 'gemini_notes') {
    return 'google_meet';
  }
  if (cleaned === 'granola') return 'granola';
  if (cleaned === 'wispr' || cleaned === 'wispr_flow') return 'wispr';
  if (cleaned === 'otter' || cleaned === 'otter_ai') return 'otter';
  if (cleaned === 'fathom') return 'fathom';
  if (cleaned === 'fireflies') return 'fireflies';
  if (cleaned === 'zoom' || cleaned === 'zoom_ai' || cleaned === 'zoom_companion') {
    return 'zoom_ai';
  }
  if (cleaned === 'google_docs' || cleaned === 'google_doc') return 'google_docs';
  if (cleaned === 'gmail') return 'gmail';
  return 'manual';
}

export function classifyMeetingNoteSource(input: {
  title?: string | null;
  sender?: string | null;
  snippet?: string | null;
  sourceSystem?: string | null;
  folder?: string | null;
}): { isMeetingNote: boolean; sourceTool: MeetingNoteSourceTool } {
  const sys = (input.sourceSystem ?? '').toLowerCase();
  const folder = (input.folder ?? '').toLowerCase();
  const haystack =
    `${input.title ?? ''} ${input.sender ?? ''} ${input.snippet ?? ''}`.toLowerCase();

  if (sys === 'granola' || /granola\.(ai|so)|\bgranola\b/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'granola' };
  }
  if (sys === 'wispr' || /wispr\s*flow|\bwispr\b/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'wispr' };
  }
  if (
    sys === 'google_meet' ||
    /notes by gemini|gemini-notes@google\.com|meet recordings|meet\.google\.com/.test(haystack)
  ) {
    return { isMeetingNote: true, sourceTool: 'google_meet' };
  }
  if (sys === 'otter' || /otter\.ai|otterpilot/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'otter' };
  }
  if (sys === 'fathom' || /fathom\.video|\bfathom\b.*(recap|summary|meeting)/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'fathom' };
  }
  if (sys === 'fireflies' || /fireflies\.ai|\bfireflies\b/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'fireflies' };
  }
  if (sys === 'zoom_ai' || /zoom\.us.*summary|ai companion|zoom meeting summary/.test(haystack)) {
    return { isMeetingNote: true, sourceTool: 'zoom_ai' };
  }

  const looksLikeMeetingText =
    folder === 'meeting notes' ||
    sys === 'meeting_notes' ||
    /\b(meeting notes|meeting minutes|board minutes|staff sync|meeting recap|meeting summary|transcript|action items|voice memo)\b/.test(
      haystack,
    );

  if (looksLikeMeetingText) {
    if (sys === 'google_docs' || sys === 'google_doc') {
      return { isMeetingNote: true, sourceTool: 'google_meet' };
    }
    return { isMeetingNote: true, sourceTool: normalizeMeetingSourceTool(sys) };
  }

  return {
    isMeetingNote: false,
    sourceTool: normalizeMeetingSourceTool(sys),
  };
}

export function extractMeetingSignals(rawText: string): {
  excerpt: string;
  decisions: string[];
} {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { excerpt: '', decisions: [] };

  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/^[\s*•\-–]+/, '').trim())
    .filter((l) => l.length >= 12 && l.length <= 240);

  const signalPattern =
    /\b(decided|decision|agreed|goal|target|launch|need to|will raise|fundrais|campaign|grant|deadline|next step|action item|priority|by [a-z]+ \d|q[1-4]|board approved|\$\d)/i;

  const decisions: string[] = [];
  for (const line of lines) {
    if (signalPattern.test(line)) {
      decisions.push(line.slice(0, 180));
      if (decisions.length >= 5) break;
    }
  }

  const collapsed = normalized.replace(/\s+/g, ' ');
  return {
    excerpt: collapsed.slice(0, 320),
    decisions,
  };
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Recent';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Recent';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(ms));
}

export function buildMeetingContextSection(input: {
  nonprofitId: string;
  notes: MeetingNoteRecord[];
  teamMessages: TeamChatSignal[];
  upcomingDeadlines: UpcomingDeadlineSignal[];
}): ContextSection | null {
  if (
    input.notes.length === 0 &&
    input.teamMessages.length === 0 &&
    input.upcomingDeadlines.length === 0
  ) {
    return null;
  }

  const blocks: string[] = ['RECENT MEETING NOTES, TEAM SIGNALS & UPCOMING DEADLINES'];

  if (input.notes.length > 0) {
    blocks.push('Meeting minutes & synced notes (cite title and source tool when referencing):');
    for (const note of input.notes.slice(0, 5)) {
      const dateStr = formatShortDate(note.recordedAt);
      const summary =
        note.decisions.length > 0 ? note.decisions.slice(0, 3).join('; ') : note.excerpt;
      blocks.push(`- [${note.sourceLabel} · ${dateStr}] ${note.title}: ${summary}`);
    }
  }

  if (input.teamMessages.length > 0) {
    blocks.push('Recent Team Chat highlights:');
    for (const msg of input.teamMessages.slice(0, 6)) {
      blocks.push(`- (${msg.when}) ${msg.content}`);
    }
  }

  if (input.upcomingDeadlines.length > 0) {
    blocks.push('Upcoming grant & event deadlines (next 90 days):');
    for (const d of input.upcomingDeadlines.slice(0, 6)) {
      blocks.push(
        `- [${d.kind === 'grant' ? 'Grant' : 'Event'} · ${formatShortDate(d.dateIso)}] ${d.title}${d.detail ? ` (${d.detail})` : ''}`,
      );
    }
  }

  return {
    id: 'meeting-notes-and-org-signals',
    kind: 'memory',
    required: false,
    content: blocks.join('\n'),
    value: 6,
    orgId: input.nonprofitId,
    visibility: 'org',
  };
}
