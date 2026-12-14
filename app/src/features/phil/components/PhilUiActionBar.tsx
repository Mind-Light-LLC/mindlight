import React from 'react';
import {
  ArrowUpRight,
  CornerDownRight,
  Download,
  FilePlus2,
  Plug,
  Send,
  Sparkles,
  Upload,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type { PhilUiAction } from '../runtime/philEnvelope';
import bubbleStyles from './phil-chat-messages/philReplyBubble.module.css';

/** One icon per kind of next step, so a row of chips scans by what each does. */
const CHIP_ICON: Record<PhilUiAction['type'], LucideIcon> = {
  seed_followup: CornerDownRight,
  navigate_mode: ArrowUpRight,
  open_creation_flow: FilePlus2,
  open_file_upload: Upload,
  stage_standing_task: Sparkles,
  trigger_export: Download,
  open_team_invite: UserPlus,
  open_integration_connect: Plug,
  handoff_to_operator: Send,
};

/**
 * Every action the person can take renders as a chip, the answer anatomy's last
 * slot. A blocked action keeps its card, because the reason it is blocked is
 * the thing to read.
 */
const isChip = (action: PhilUiAction) => action.gate.availability !== 'blocked';

export const PhilUiActionBar = ({
  uiActions,
  onExecute,
}: {
  uiActions?: PhilUiAction[] | null;
  onExecute: (action: PhilUiAction) => void | Promise<void>;
}) => {
  if (!Array.isArray(uiActions) || uiActions.length === 0) return null;
  const chips = uiActions.filter(isChip);
  const cards = uiActions.filter((action) => !isChip(action));

  return (
    <div style={{ display: 'grid', gap: '0.7rem', marginTop: '0.85rem' }}>
      {chips.length > 0 ? (
        <div
          role="group"
          aria-label="Next steps"
          data-testid="phil-follow-up-chips"
          className={bubbleStyles.chips}
        >
          {chips.map((action, index) => {
            const Icon = CHIP_ICON[action.type] ?? ArrowUpRight;
            return (
              <button
                key={`${action.type}-${index}`}
                type="button"
                className={bubbleStyles.chip}
                onClick={() =>
                  void onExecute(
                    action.type === 'seed_followup' ? { ...action, submit: true } : action,
                  )
                }
              >
                <Icon size={15} strokeWidth={2.1} className={bubbleStyles.chipIcon} aria-hidden />
                {action.label}
              </button>
            );
          })}
        </div>
      ) : null}
      {cards.map((action, index) => {
        const blocked = action.gate.availability === 'blocked';
        return (
          <button
            key={`${action.type}-${index}`}
            onClick={() => void onExecute(action)}
            style={{
              textAlign: 'left',
              padding: '0.85rem 1rem',
              borderRadius: '14px',
              border: blocked
                ? '1px solid color-mix(in srgb, var(--ml-color-danger, #b91c1c) 20%, transparent)'
                : '1px solid var(--ml-color-border-subtle, rgba(0, 0, 0, 0.08))',
              background: blocked
                ? 'color-mix(in srgb, var(--ml-color-danger, #b91c1c) 7%, transparent)'
                : 'var(--ml-color-surface-card, rgba(255, 255, 255, 0.96))',
              cursor: 'pointer',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '0.75rem',
                alignItems: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  color: 'var(--ml-color-text-primary, #1f2937)',
                }}
              >
                {action.label}
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: blocked
                    ? 'var(--ml-color-danger, #b91c1c)'
                    : 'var(--ml-color-accent-gold, #7c5f10)',
                }}
              >
                {blocked ? 'Blocked' : 'Ready'}
              </span>
            </div>
            <div
              style={{
                marginTop: '0.35rem',
                fontSize: '0.74rem',
                lineHeight: 1.5,
                /* --ml-color-danger-ink is the label color FOR a solid danger
                   pane (white at :root); on this quiet card it painted white
                   description text. Danger for the blocked copy, muted else. */
                color: blocked
                  ? 'var(--ml-color-danger, #7f1d1d)'
                  : 'var(--ml-color-text-muted, #4b5563)',
              }}
            >
              {action.gate.reasonText}
            </div>
            {action.gate.requestAccessHint ? (
              <div
                style={{
                  marginTop: '0.3rem',
                  fontSize: '0.7rem',
                  color: 'var(--ml-color-text-muted, #6b7280)',
                }}
              >
                {action.gate.requestAccessHint}
              </div>
            ) : null}
          </button>
        );
      })}
    </div>
  );
};
