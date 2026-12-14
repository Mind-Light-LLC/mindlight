import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { describeEvidenceVerdict } from './evidenceVerdictState';
import type { PhilTurnEvidenceVerdict } from '../../runtime/assistant-session/boundEvidenceVerdictClient';

/**
 * The evidence verdict, at the answer, in one compact line.
 *
 * `PhilInlineCitations` above says WHAT Phil read. This says whether the
 * validate phase found that reading sufficient for the factual claims the turn
 * asserted, plus whether any monetary figure diverged from the record it cited.
 * Both come from `message.evidence.verdict`, which the client never read until
 * now, so a turn that asserted three claims and cited none looked identical to
 * one that cited all three.
 *
 * Deliberately quiet chrome: one row, text-weight, no panel. It sits under the
 * citation chips because it is a statement ABOUT them, and `describeEvidenceVerdict`
 * renders nothing at all on a turn with no factual claim on the line, so the
 * badge keeps meaning where it does appear.
 */

export interface PhilEvidenceVerdictNoteProps {
  verdict?: PhilTurnEvidenceVerdict | null;
}

const ROW_STYLE = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  fontSize: '0.68rem',
  lineHeight: 1.45,
} as const;

export function PhilEvidenceVerdictNote({ verdict }: PhilEvidenceVerdictNoteProps) {
  const note = describeEvidenceVerdict(verdict);
  if (!note) return null;

  const { grounding, divergence } = note;
  const isGrounded = grounding?.tone === 'grounded';

  return (
    <div
      data-testid="phil-evidence-verdict"
      data-grounding={grounding?.tone ?? 'none'}
      data-divergent={divergence ? 'true' : 'false'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
        marginTop: '0.4rem',
      }}
    >
      {grounding ? (
        <div
          style={{
            ...ROW_STYLE,
            color: isGrounded
              ? 'var(--ml-color-text-muted, #64748b)'
              : 'var(--ml-color-warning, #b45309)',
          }}
        >
          {isGrounded ? (
            <ShieldCheck size={12} aria-hidden="true" />
          ) : (
            <ShieldAlert size={12} aria-hidden="true" />
          )}
          <span style={{ fontWeight: 600 }}>{grounding.label}</span>
          <span>·</span>
          <span>{grounding.detail}</span>
        </div>
      ) : null}

      {divergence ? (
        <div
          data-testid="phil-evidence-divergence"
          style={{ ...ROW_STYLE, color: 'var(--ml-color-warning, #b45309)' }}
        >
          <AlertTriangle size={12} aria-hidden="true" />
          <span>{divergence}</span>
        </div>
      ) : null}
    </div>
  );
}
