import type { CSSProperties } from 'react';
import { Clock, MessageSquare, Undo2 } from 'lucide-react';
import type { TaskDraftRow as TaskDraft } from '@api';
import { GlassButton, GlassListRow } from '@components/ui/glass';
import { accentForTab } from '@features/phil';
import { relativeTimeLabel } from './agentTaskLedger';
import { draftPromptFor, draftRecordId } from './taskDrafts';
import { agentTaskRowDomId, workspaceLabelForTab } from './types';

/**
 * One draft a widget task wrote at Suggest. Nothing ran: the draft is Phil's
 * suggestion, and acting on it goes through Phil, which stages any change for
 * approval. Same row anatomy as `TaskRow` (tab chip, title, time line, actions).
 */

export interface TaskDraftRowProps {
  draft: TaskDraft;
  setAside?: boolean;
  onToggleSetAside: (recordId: string) => void;
}

const chipStyle = (accent: string): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0.15rem 0.5rem',
  borderRadius: '999px',
  fontSize: '0.68rem',
  fontWeight: 800,
  letterSpacing: '0.02em',
  color: accent,
  background: 'rgba(255, 255, 255, 0.65)',
  border: `1px solid ${accent}`,
  whiteSpace: 'nowrap',
});

const draftTextStyle: CSSProperties = {
  margin: '0.35rem 0 0 0.25rem',
  fontSize: '0.8rem',
  lineHeight: 1.45,
  whiteSpace: 'pre-line',
  display: '-webkit-box',
  WebkitLineClamp: 4,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
};

export function draftSubtitle(finishedAt: string, now: Date = new Date()): string {
  const when = relativeTimeLabel(finishedAt, now);
  return when
    ? `Phil drafted this ${when}. Nothing has run.`
    : 'Phil drafted this. Nothing has run.';
}

export function TaskDraftRow({
  draft,
  setAside = false,
  onToggleSetAside,
}: TaskDraftRowProps): JSX.Element {
  const tab = draft.tab ?? 'phil';
  const accent = accentForTab(tab);
  const id = draftRecordId(draft);

  const askPhil = () => {
    window.dispatchEvent(
      new CustomEvent('open-phil', { detail: { prompt: draftPromptFor(draft) } }),
    );
  };

  return (
    <li
      id={agentTaskRowDomId(id)}
      tabIndex={-1}
      style={{ listStyle: 'none', outlineOffset: '2px' }}
      aria-label={`${workspaceLabelForTab(tab)} task draft: ${draft.title}`}
    >
      <GlassListRow
        as="div"
        title={draft.title}
        subtitle={draftSubtitle(draft.finishedAt)}
        leading={<span style={chipStyle(accent)}>{workspaceLabelForTab(tab)}</span>}
        trailing={
          <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.45rem', flexShrink: 0 }}>
            <GlassButton
              size="sm"
              tone="gold"
              aria-label={`Ask Phil to do this: ${draft.title}`}
              onClick={askPhil}
            >
              <MessageSquare size={14} aria-hidden /> Ask Phil to do this
            </GlassButton>
            <GlassButton
              size="sm"
              tone="clear"
              aria-label={
                setAside
                  ? `Bring back: ${draft.title}`
                  : `Not now, set aside for you: ${draft.title}`
              }
              onClick={() => onToggleSetAside(id)}
            >
              {setAside ? <Undo2 size={14} aria-hidden /> : <Clock size={14} aria-hidden />}{' '}
              {setAside ? 'Bring back' : 'Not now'}
            </GlassButton>
          </span>
        }
        style={{ borderLeft: `4px solid ${accent}` }}
        data-testid={`task-draft-${draft.runId}`}
      />
      <p style={draftTextStyle}>{draft.draft}</p>
    </li>
  );
}
