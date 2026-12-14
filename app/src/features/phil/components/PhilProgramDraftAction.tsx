import { brand } from '@styles/palette';
import { accentGlass } from '@styles/accentGlass';
/**
 * PhilProgramDraftAction: slim human-approval affordance under a Phil chat
 * message that reads as a program design. Rendering executes NOTHING; only the
 * explicit click on "Generate this program" calls the injected `onCreate`,
 * which routes through the governed `assistantActions.execute('program-create')`
 * path and creates a DRAFT program row.
 *
 * States: idle -> working -> created (with "Open Programs" link) / failed
 * (reason text surfaced honestly, retry allowed; a duplicate-draft result
 * offers "Open Programs" instead of retry).
 *
 * The executor arrives by injection (`onCreate`), so the row is testable with
 * a fake and never imports `@api` at runtime itself. No `any`.
 */

import React from 'react';
import { Sparkles, Check, AlertCircle } from 'lucide-react';
import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';
import type { AssistantActionResult } from '@api';
import type { ProgramDesignDraft } from '../utils/parseProgramDesignFromChat';

export interface PhilProgramDraftActionProps {
  draft: ProgramDesignDraft;
  /** False in read-only shared threads: the affordance is disabled. */
  allowCreate: boolean;
  /** Injected executor; resolves to the assistant-action result. */
  onCreate: (draft: ProgramDesignDraft) => Promise<AssistantActionResult>;
  'data-testid'?: string;
}

const GOLD = '#D4AF37';

type Phase = 'idle' | 'working' | 'created' | 'failed';

const rowStyle: React.CSSProperties = {
  marginTop: '0.55rem',
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.5rem',
  padding: '0.45rem 0.6rem',
  borderRadius: 10,
  background: `${GOLD}0d`,
  border: `1px solid ${GOLD}3d`,
  maxWidth: 520,
};

const hintStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  color: 'var(--ml-color-text-primary, #6B7280)',
  lineHeight: 1.4,
  minWidth: 0,
  flex: '1 1 180px',
};

const linkButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  color: 'var(--ml-color-text-primary, #8B6C2F)',
  fontSize: '0.76rem',
  fontWeight: 700,
  textDecoration: 'underline',
  cursor: 'pointer',
};

/** Strip the handler's markdown bold so reason text reads cleanly as plain text. */
function plainMessage(message: string): string {
  return message.replace(/\*\*/g, '').trim();
}

export function PhilProgramDraftAction({
  draft,
  allowCreate,
  onCreate,
  'data-testid': testId = 'phil-program-draft-action',
}: PhilProgramDraftActionProps) {
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [reason, setReason] = React.useState<string>('');

  const alreadyExists = phase === 'failed' && /already exists/i.test(reason);
  const canClick = allowCreate && (phase === 'idle' || phase === 'failed');

  const runCreate = React.useCallback(async () => {
    if (!allowCreate) return;
    setPhase('working');
    setReason('');
    try {
      const result = await onCreate(draft);
      if (result.success) {
        setPhase('created');
      } else {
        setPhase('failed');
        setReason(plainMessage(result.message || 'The program could not be created.'));
      }
    } catch (err) {
      setPhase('failed');
      setReason(err instanceof Error ? err.message : 'The program could not be created.');
    }
  }, [allowCreate, onCreate, draft]);

  const openPrograms = React.useCallback(() => {
    dispatchDashboardTabNavigation('programs', 'Open Programs');
  }, []);

  if (phase === 'created') {
    return (
      <div style={rowStyle} data-testid={testId} data-phase={phase}>
        <Check size={14} color="#16A34A" style={{ flexShrink: 0 }} />
        <span
          style={{
            fontSize: '0.78rem',
            fontWeight: 600,
            color: 'var(--ml-color-success-ink, #166534)',
          }}
        >
          Draft program created
        </span>
        <button
          type="button"
          data-testid="phil-program-draft-open-programs"
          onClick={openPrograms}
          style={linkButtonStyle}
        >
          Open Programs
        </button>
      </div>
    );
  }

  return (
    <div style={rowStyle} data-testid={testId} data-phase={phase}>
      {!alreadyExists ? (
        <button
          type="button"
          data-testid="phil-program-draft-generate"
          onClick={() => void runCreate()}
          disabled={!canClick}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.38rem 0.75rem',
            borderRadius: 9,
            border: 'none',
            background: String(accentGlass(brand.gold).background),
            color: canClick ? '#1a1a1a' : 'var(--ml-color-text-primary, #A8A29E)',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: canClick ? 'pointer' : 'not-allowed',
            flexShrink: 0,
          }}
        >
          <Sparkles size={13} />
          {phase === 'working'
            ? 'Creating…'
            : phase === 'failed'
              ? 'Try again'
              : 'Generate this program'}
        </button>
      ) : null}

      {phase === 'failed' ? (
        <span
          data-testid="phil-program-draft-error"
          style={{
            ...hintStyle,
            color: 'var(--ml-color-danger-ink, #92400E)',
            display: 'inline-flex',
            alignItems: 'flex-start',
            gap: '0.3rem',
          }}
        >
          <AlertCircle size={12} style={{ marginTop: 2, flexShrink: 0 }} />
          <span>{reason}</span>
        </span>
      ) : (
        <span style={hintStyle}>
          Creates a draft program &ldquo;{draft.name}&rdquo; in your Programs workspace. Nothing
          runs without your click.
        </span>
      )}

      {alreadyExists ? (
        <button
          type="button"
          data-testid="phil-program-draft-open-programs"
          onClick={openPrograms}
          style={linkButtonStyle}
        >
          Open Programs
        </button>
      ) : null}
    </div>
  );
}
