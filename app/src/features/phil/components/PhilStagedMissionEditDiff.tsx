import React from 'react';
import type { StagedCommitAction } from '../runtime/stagedCommitAction';

/**
 * The body of a staged `mission_edit` under the draft card: what the field
 * holds NOW and why Phil proposes the change. The PROPOSED text is the draft
 * itself, so the card shows it in its message box (`PhilStagedCommitCard`
 * passes it as the preview) and names the field in its detail line. Split out
 * of `PhilStagedCommitCard` so this one concern is readable alone.
 *
 * `readCurrentValue` is injected (the card never imports data access). Three
 * honest states: the current text; `null`, rendered as "empty"; and no reader,
 * a failing read, or a read still in flight, which shows no "Now" line at all
 * rather than a guess.
 */

type MissionEdit = Extract<StagedCommitAction, { kind: 'mission_edit' }>;

export type ReadCurrentValue = () => Promise<{ ok: true; value: string | null } | { ok: false }>;

const LINE: React.CSSProperties = {
  margin: '0 0 0.25rem',
  fontSize: '0.8125rem',
  lineHeight: 1.45,
  color: 'var(--ml-color-text-muted)',
  whiteSpace: 'pre-wrap',
};

export function PhilStagedMissionEditDiff({
  action,
  readCurrentValue,
}: {
  action: MissionEdit;
  readCurrentValue?: ReadCurrentValue;
}) {
  const [currentValue, setCurrentValue] = React.useState<string | null | undefined>(undefined);
  React.useEffect(() => {
    if (!readCurrentValue) return undefined;
    let cancelled = false;
    void readCurrentValue()
      .then((result) => {
        if (!cancelled && result.ok) setCurrentValue(result.value);
      })
      .catch(() => {
        /* a failed read shows no "Now" line */
      });
    return () => {
      cancelled = true;
    };
  }, [action, readCurrentValue]);

  return (
    <div>
      {currentValue !== undefined ? (
        <p data-testid="phil-staged-commit-current" style={LINE}>
          <span style={{ fontWeight: 600 }}>Now:</span>{' '}
          {currentValue === null ? <em>empty</em> : currentValue}
        </p>
      ) : null}
      <p style={{ ...LINE, margin: 0 }}>Rationale: {action.rationale}</p>
    </div>
  );
}
