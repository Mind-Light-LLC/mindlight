import type { PhilOrbState } from '../island-dock/philOrbState';

/** The field's label on every surface. */
export const PILL_BAR_FIELD_LABEL = 'Message Phil';

/** The placeholder on Home, and on any tab without its own question. */
export const PILL_BAR_DEFAULT_PLACEHOLDER = 'Ask Phil anything';

/**
 * One example question per tab (2026-11-16). The placeholder used to borrow
 * the rail's one-line description of the tab ("Donor relationships, gifts,
 * and stewardship in one view"), which read as a caption, not as something to
 * type. Each line now starts the way a person would ask, about the things that
 * tab holds. The memory ids cover the door names the shell has used for that
 * sheet, so whichever one the frame passes lands on the same line.
 */
const TAB_PLACEHOLDERS: Record<string, string> = {
  home: PILL_BAR_DEFAULT_PLACEHOLDER,
  donors: 'Ask about a donor, a gift, or a thank-you',
  financials: 'Ask about cash, a fund, or a bill',
  grants: 'Ask about a grant, a deadline, or a report',
  programs: 'Ask about a program, its people, or its results',
  events: 'Ask about an event, a guest list, or tickets',
  campaigns: 'Ask about a campaign, an appeal, or a mailing',
  impact: 'Ask about outcomes, stories, or an impact report',
  team: 'Ask about your team, a role, or a volunteer',
  'discovery-map': 'Ask about funders and partners near you',
  verification: 'Ask about your verification steps',
  trail: 'Ask what changed, and who changed it',
  memory: 'Ask about anything in here',
  'memory-files': 'Ask about anything in here',
  knowledge: 'Ask about anything in here',
  files: 'Ask about anything in here',
};

const MAX_WORKSPACE_PLACEHOLDER_LENGTH = 80;

export function pillBarPlaceholder(rootTab: string, workspacePlaceholder?: string | null): string {
  if (typeof workspacePlaceholder === 'string') {
    const trimmed = workspacePlaceholder.trim();
    if (trimmed.length > 0 && trimmed.length <= MAX_WORKSPACE_PLACEHOLDER_LENGTH) {
      return trimmed;
    }
  }
  return TAB_PLACEHOLDERS[rootTab] ?? PILL_BAR_DEFAULT_PLACEHOLDER;
}

/**
 * The bar's one chip: Phil is working, something waits on you, or an idle orb
 * opener when a thread exists (no visible "Resume" label). Null at rest with
 * nothing to go back to, so a new workspace shows only the field.
 */
export interface PillBarChip {
  kind: 'working' | 'attention' | 'idle';
  orbState: PhilOrbState;
  label: string;
}

export function pillBarChip({
  orbState,
  statusLine,
  attentionCount,
  hasThread,
}: {
  orbState: PhilOrbState;
  statusLine: string;
  attentionCount: number;
  hasThread: boolean;
}): PillBarChip | null {
  if ((orbState === 'thinking' || orbState === 'responding') && statusLine) {
    return { kind: 'working', orbState, label: statusLine };
  }
  if (orbState === 'attention' && attentionCount > 0) {
    const verb = attentionCount === 1 ? 'needs' : 'need';
    return { kind: 'attention', orbState, label: `${attentionCount} ${verb} your OK` };
  }
  if (hasThread) return { kind: 'idle', orbState: 'idle', label: '' };
  return null;
}

/** "PDF, 184 KB": the attachment card's second line. */
export function attachmentMeta(file: Pick<File, 'type' | 'size'>): string {
  const subtype = (file.type.split('/')[1] ?? '').toUpperCase();
  const kind = subtype || 'File';
  const kb = file.size / 1024;
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  return `${kind}, ${size}`;
}
