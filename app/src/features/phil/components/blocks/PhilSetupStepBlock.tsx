import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import type {
  PhilCitation,
  PhilSetupStepBlock as PhilSetupStepBlockData,
} from '@/types/philEnvelope';
import {
  domainAccentStyleVars,
  resolveBlockDomainAccent,
  type DomainAccentSource,
} from './philBlockAccent';
import { PhilBlockCitations } from './PhilBlockCitations';

/**
 * The CREDENTIAL HANDOFF card. Not the generic step renderer.
 *
 * Most of setup is an interview: prose plus `clarify` reply chips, no chrome.
 * This is the one rung that earns a card, because it is a browser navigation
 * across a security boundary and should feel deliberate and rare.
 *
 * There is no progress meter here, deliberately. The first version of this block
 * had one, and a progress bar attached to a message is the strongest admin-box
 * tell there is: nothing a person says to you comes with a completion meter.
 * Progress is something Phil occasionally says in words.
 *
 * Delegation is offered ONLY for a `credential` step, because it is the only
 * cost a third party can absorb: nobody else can tell us which of an org's funds
 * are restricted, but plenty of people hold the QuickBooks login. Offering it on
 * an `owner_knowledge` step would invite handing off the one thing that cannot
 * be handed off.
 *
 * Rendering executes nothing. Every affordance calls back out to the host, which
 * routes the state change through the normal governed write path.
 */
export interface PhilSetupStepBlockProps {
  block: PhilSetupStepBlockData;
  /** Host handler for the step's affordances. Absent renders them disabled. */
  onSetupStepAction?: (
    action: 'primary' | 'delegate' | 'defer',
    block: PhilSetupStepBlockData,
  ) => void;
  onCitationActivate?: (citation: PhilCitation) => void;
  'data-testid'?: string;
}

/* Scene-token colors; the static palette.ts inks this card used cannot follow
   the morning/evening switch the chat surface now lives on. */
const GOLD = 'var(--ml-color-accent-gold, #d4af37)';

export function PhilSetupStepBlock({
  block,
  onSetupStepAction,
  onCitationActivate,
  'data-testid': testId = 'phil-block-setup-step',
}: PhilSetupStepBlockProps) {
  const enabled = typeof onSetupStepAction === 'function';
  const act = (action: 'primary' | 'delegate' | 'defer') => () =>
    onSetupStepAction?.(action, block);
  const resolvedAccent = resolveBlockDomainAccent(block as DomainAccentSource);

  const quietBtn: React.CSSProperties = {
    background: 'none',
    border: 'none',
    padding: 0,
    fontSize: '0.78rem',
    fontWeight: 600,
    color: 'var(--ml-color-text-muted, #888888)',
    cursor: enabled ? 'pointer' : 'not-allowed',
  };

  return (
    <section
      aria-label={`Setup step: ${block.ask}`}
      data-testid={testId}
      data-block-kind="setup_step"
      data-step-key={block.stepKey}
      data-cost={block.cost}
      data-accent={resolvedAccent?.domain}
      style={{
        ...domainAccentStyleVars(resolvedAccent),
        marginTop: '0.3rem',
        borderRadius: 14,
        border: resolvedAccent
          ? `1px solid ${resolvedAccent.border}`
          : '1px solid var(--ml-color-border-subtle, rgba(0, 0, 0, 0.08))',
        ...(resolvedAccent ? { borderLeft: `3px solid ${resolvedAccent.hex}` } : {}),
        overflow: 'hidden',
        background: String(neutralGlass().background),
      }}
    >
      <div
        style={{ padding: '0.85rem 1rem 0.8rem', display: 'flex', flexDirection: 'column', gap: 8 }}
      >
        <p
          data-testid="phil-block-setup-step-ask"
          style={{
            margin: 0,
            fontSize: '0.98rem',
            fontWeight: 700,
            lineHeight: 1.3,
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {block.ask}
        </p>

        {block.why ? (
          <p
            style={{
              margin: 0,
              fontSize: '0.82rem',
              lineHeight: 1.55,
              color: 'var(--ml-color-text-muted, #666666)',
            }}
          >
            {block.why}
          </p>
        ) : null}

        <div
          style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginTop: 2 }}
        >
          <button
            type="button"
            onClick={act('primary')}
            disabled={!enabled}
            data-testid="phil-block-setup-step-primary"
            style={{
              background: resolvedAccent ? resolvedAccent.soft : GOLD,
              /* Accent-ink token: dark on the light-gold evening accent,
                 near-white on the bronze morning accent. */
              color: resolvedAccent
                ? 'var(--ml-color-text-primary, #1a1a1a)'
                : 'var(--ml-color-accent-gold-ink, #fdfaf2)',
              border: resolvedAccent ? `1px solid ${resolvedAccent.border}` : 'none',
              borderRadius: 10,
              padding: '0.42rem 0.85rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: enabled ? 'pointer' : 'not-allowed',
              opacity: enabled ? 1 : 0.55,
            }}
          >
            {block.actionLabel}
          </button>

          {block.cost === 'credential' ? (
            <button
              type="button"
              onClick={act('delegate')}
              disabled={!enabled}
              data-testid="phil-block-setup-step-delegate"
              style={{ ...quietBtn, textDecoration: 'underline', textUnderlineOffset: 3 }}
            >
              Someone else handles this
            </button>
          ) : null}

          <button
            type="button"
            onClick={act('defer')}
            disabled={!enabled}
            data-testid="phil-block-setup-step-defer"
            style={quietBtn}
          >
            Not now
          </button>
        </div>

        <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
      </div>
    </section>
  );
}
