import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { PhilGuardrailsState } from '@api/domains/intelligence/intelligenceApiTypes';
import { CardHead } from './PhilPageCards';
import styles from './philPage.module.css';

export interface PhilGuardrailsPatch {
  paused?: boolean;
  pauseReason?: string | null;
  autoEnabled?: boolean;
  autoMaxAmountCents?: number;
  allowExternalSendAuto?: boolean;
}

export interface PhilGuardrailsPanel {
  loading: boolean;
  error: boolean;
  canEdit: boolean;
  saving: boolean;
  saveError: string | null;
  state: PhilGuardrailsState | null;
  retry: () => void;
  save: (patch: PhilGuardrailsPatch) => Promise<boolean>;
}

const INPUT_STYLE = {
  height: '32px',
  padding: '0 10px',
  border: '1px solid rgba(146, 112, 44, 0.26)',
  borderRadius: '10px',
  background: 'transparent',
  color: 'inherit',
  font: 'inherit',
  fontSize: '12.5px',
} as const;

const ROW_CONTROLS_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '8px',
} as const;

function formatDollars(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars)
    ? `$${dollars.toLocaleString('en-US')}`
    : `$${dollars.toFixed(2)}`;
}

function postureChip(state: PhilGuardrailsState): { label: string; tone: 'done' | 'wait' | 'off' } {
  if (state.paused) return { label: 'Phil paused', tone: 'off' };
  if (state.autoEnabled) return { label: 'Auto within ceiling', tone: 'done' };
  return { label: 'Approvals required', tone: 'wait' };
}

/**
 * Organization-level Phil operator guardrails:
 *  - Leadership (`owner | admin | executive_director`) edits Pause Phil, pause reason,
 *    autonomous execution ceiling, and external-send auto guardrails.
 *  - Non-leadership seats see a read-only posture badge and current limits.
 *  - Mutations update only after `phil-ops` confirms persistence; errors surface via `role="alert"`.
 */
export function PhilGuardrailsCard({ guardrails }: { guardrails: PhilGuardrailsPanel }) {
  const { state, canEdit, loading, error, saving, saveError, retry, save } = guardrails;
  const [reasonDraft, setReasonDraft] = useState('');
  const [ceilingDollarsDraft, setCeilingDollarsDraft] = useState('0');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setReasonDraft(state.pauseReason ?? '');
    setCeilingDollarsDraft(String(Math.floor(state.autoMaxAmountCents / 100)));
  }, [state]);

  const badge = state ? postureChip(state) : null;
  const alertMessage = localError ?? saveError;

  const handleTogglePause = async () => {
    if (!state || saving) return;
    setLocalError(null);
    const nextPaused = !state.paused;
    await save({
      paused: nextPaused,
      pauseReason: nextPaused ? reasonDraft.trim() || null : null,
    });
  };

  const handleSavePauseReason = async () => {
    if (!state || !state.paused || saving) return;
    setLocalError(null);
    await save({ paused: true, pauseReason: reasonDraft.trim() || null });
  };

  const handleToggleAuto = async () => {
    if (!state || saving) return;
    setLocalError(null);
    await save({ autoEnabled: !state.autoEnabled });
  };

  const handleSaveCeiling = async () => {
    if (!state || saving) return;
    const parsed = Number(ceilingDollarsDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
      setLocalError('Enter a whole dollar ceiling between $0 and $1,000,000.');
      return;
    }
    setLocalError(null);
    await save({ autoMaxAmountCents: Math.round(parsed * 100) });
  };

  const handleToggleExternalSend = async () => {
    if (!state || saving) return;
    setLocalError(null);
    await save({ allowExternalSendAuto: !state.allowExternalSendAuto });
  };

  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-guardrails"
      data-testid="phil-guardrails"
    >
      <CardHead
        id="phil-page-guardrails"
        icon={Shield}
        title="Guardrails"
        aside={
          badge ? (
            <span
              className={styles.chip}
              data-tone={badge.tone}
              data-testid="phil-guardrails-posture"
            >
              {badge.label}
            </span>
          ) : (
            'Pause Phil and autonomous execution limits'
          )
        }
      />

      {loading ? (
        <SurfaceState state="loading" shape="rows" lines={3} label="Loading Phil guardrails" />
      ) : error && !state ? (
        <SurfaceState
          state="error"
          surface="light"
          message="Phil's guardrails did not load."
          retry={retry}
        />
      ) : !state ? null : !canEdit ? (
        <div data-testid="phil-guardrails-readonly">
          <ul className={styles.list}>
            <li className={styles.item}>
              <span className={styles.itemText}>
                <b>{state.paused ? 'Phil is paused' : 'Phil is active'}</b>
                <small>
                  {state.paused
                    ? state.pauseReason
                      ? `Reason: ${state.pauseReason}`
                      : 'Autonomous and background work is paused for this workspace.'
                    : 'Every consequential action routes through workspace rules and approvals.'}
                </small>
              </span>
              <span className={styles.chip} data-tone={state.paused ? 'off' : 'done'}>
                {state.paused ? 'Paused' : 'Active'}
              </span>
            </li>
            <li className={styles.item}>
              <span className={styles.itemText}>
                <b>Autonomous execution</b>
                <small>
                  {state.autoEnabled
                    ? `Enabled up to ${formatDollars(state.autoMaxAmountCents)} per action · External sends: ${
                        state.allowExternalSendAuto ? 'Allowed' : 'Approval required'
                      }`
                    : 'Off. Every action waits for a named human approval.'}
                </small>
              </span>
              <span className={styles.chip} data-tone={state.autoEnabled ? 'done' : 'off'}>
                {state.autoEnabled ? formatDollars(state.autoMaxAmountCents) : 'Off'}
              </span>
            </li>
          </ul>
          <p className={styles.note}>
            Workspace owners, executive directors, and admins can change Phil&apos;s guardrails.
          </p>
        </div>
      ) : (
        <>
          <ul className={styles.list}>
            <li className={styles.item}>
              <span className={styles.itemText}>
                <b>Pause Phil</b>
                <small>
                  {state.paused
                    ? state.pauseReason
                      ? `Paused: ${state.pauseReason}`
                      : 'Phil is paused across autonomous runs and background monitors.'
                    : 'Stop autonomous actions and new background runs across this workspace.'}
                </small>
              </span>
              <div style={ROW_CONTROLS_STYLE}>
                <input
                  type="text"
                  aria-label="Pause reason"
                  placeholder="Pause reason (optional)"
                  maxLength={1000}
                  value={reasonDraft}
                  onChange={(event) => setReasonDraft(event.target.value)}
                  disabled={saving}
                  style={INPUT_STYLE}
                />
                {state.paused && reasonDraft.trim() !== (state.pauseReason ?? '') ? (
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => void handleSavePauseReason()}
                    disabled={saving}
                  >
                    Save reason
                  </button>
                ) : null}
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.paused}
                  aria-label="Pause Phil"
                  className={state.paused ? `${styles.btn} ${styles.btnGold}` : styles.btn}
                  onClick={() => void handleTogglePause()}
                  disabled={saving}
                >
                  {state.paused ? 'Resume Phil' : 'Pause Phil'}
                </button>
              </div>
            </li>

            <li className={styles.item}>
              <span className={styles.itemText}>
                <b>Auto execution ceiling</b>
                <small>
                  {state.autoEnabled
                    ? `Phil may run low-risk actions automatically up to ${formatDollars(state.autoMaxAmountCents)}.`
                    : 'Off. Turn on only if Phil may complete routine actions within a dollar ceiling.'}
                </small>
              </span>
              <div style={ROW_CONTROLS_STYLE}>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  inputMode="numeric"
                  aria-label="Auto execution ceiling (USD)"
                  value={ceilingDollarsDraft}
                  onChange={(event) => setCeilingDollarsDraft(event.target.value)}
                  disabled={saving}
                  style={{ ...INPUT_STYLE, width: '112px' }}
                />
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => void handleSaveCeiling()}
                  disabled={saving}
                >
                  Save ceiling
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.autoEnabled}
                  aria-label="Allow autonomous execution"
                  className={state.autoEnabled ? `${styles.btn} ${styles.btnGold}` : styles.btn}
                  onClick={() => void handleToggleAuto()}
                  disabled={saving}
                >
                  {state.autoEnabled ? 'Auto on' : 'Auto off'}
                </button>
              </div>
            </li>

            <li className={styles.item}>
              <span className={styles.itemText}>
                <b>External sends without approval</b>
                <small>
                  {state.allowExternalSendAuto
                    ? 'Allowed when Auto execution is on and within ceiling.'
                    : 'Blocked. Outbound emails and texts always wait for a human approval.'}
                </small>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={state.allowExternalSendAuto}
                aria-label="Allow autonomous external sends"
                className={
                  state.allowExternalSendAuto ? `${styles.btn} ${styles.btnGold}` : styles.btn
                }
                onClick={() => void handleToggleExternalSend()}
                disabled={saving}
              >
                {state.allowExternalSendAuto ? 'Allowed' : 'Require approval'}
              </button>
            </li>
          </ul>
          {alertMessage ? (
            <p className={styles.note} role="alert" data-testid="phil-guardrails-error">
              {alertMessage}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
