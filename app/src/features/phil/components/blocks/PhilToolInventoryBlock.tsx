import React, { useCallback, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type {
  PhilCitation,
  PhilToolInventoryBlock as PhilToolInventoryBlockData,
} from '@/types/philEnvelope';
import { CONNECTORS } from '@config/integrations/catalog';
import {
  domainAccentStyleVars,
  resolveBlockDomainAccent,
  type DomainAccentSource,
} from './philBlockAccent';
import { PhilBlockCitations } from './PhilBlockCitations';

/**
 * THE TOOL INVENTORY: one ask, many answers.
 *
 * Pills rather than a card, and multi-select rather than chips, because this is
 * the one setup question where the honest answer is usually several things at
 * once. Ticking a name costs nothing (no login, no admin, no decision), which is
 * why the one-ask-at-a-time rule that governs every other rung does not apply
 * here. Connecting stays one at a time, on `setup_step`.
 *
 * Selecting executes NOTHING, exactly like every other block. Submitting hands
 * the ticked keys to the host, which sends them as one ordinary follow-up
 * message. The answer therefore lands in the transcript Phil reads on the next
 * turn, rather than a side channel he cannot see.
 *
 * "None of these" is a first-class answer, not a cancel. An org running a system
 * nobody has integrated, or none at all, is telling us something the ladder needs
 * to hear, and burying that behind a dismiss would read it as silence.
 */

export interface PhilToolInventoryBlockProps {
  block: PhilToolInventoryBlockData;
  /** Host handler. Absent renders the block read-only rather than hiding it. */
  onToolInventorySubmit?: (keys: string[], block: PhilToolInventoryBlockData) => void;
  onCitationActivate?: (citation: PhilCitation) => void;
  'data-testid'?: string;
}

const GOLD = 'var(--ml-color-accent-gold, #d4af37)';
const INK = 'var(--ml-color-text-primary, inherit)';
const MUTED = 'var(--ml-color-text-muted, #8a8a8a)';
const HAIRLINE = 'var(--ml-color-border-subtle, rgba(128,128,128,0.28))';

/**
 * Connector keys with a real brand SVG under `public/logos/integrations/`.
 * Everything else falls back to a tinted monogram, so an org naming a tool we
 * have no asset for still reads as a first-class option rather than a broken
 * image. Add a key here when an asset is dropped in that folder.
 */
const LOGO_KEYS = new Set<string>([
  'asana',
  'billcom',
  'expensify',
  'google',
  'hubspot',
  'mailchimp',
  'plaid',
  'quickbooks',
  'salesforce',
  'slack',
  'stripe',
  'zoom',
]);

const CATALOG = new Map(CONNECTORS.map((c) => [c.key, c]));

/** The brand mark, or a tinted monogram when there is no asset. */
function ToolMark({ optionKey, label }: { optionKey: string; label: string }): JSX.Element {
  const spec = CATALOG.get(optionKey);
  const size = 18;
  if (LOGO_KEYS.has(optionKey)) {
    return (
      <img
        src={`/logos/integrations/${optionKey}.svg`}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        style={{ display: 'block', flexShrink: 0, borderRadius: 4 }}
      />
    );
  }
  // A catalogued connector carries its own brand colour, so the monogram reads
  // as that company. One we do not catalogue gets NEUTRAL chrome rather than an
  // invented tint: picking a colour for somebody else's brand is a worse answer
  // than declining to, and it would put a literal in this file with nothing
  // behind it.
  const tint = spec?.color ?? null;
  const abbr = spec?.abbr ?? label.slice(0, 2).toUpperCase();
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 4,
        background: tint ? `${tint}1f` : 'var(--ml-color-surface-muted, rgba(128,128,128,0.12))',
        color: tint ?? MUTED,
        fontSize: 9,
        fontWeight: 800,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        letterSpacing: '0.02em',
      }}
    >
      {abbr}
    </span>
  );
}

export function PhilToolInventoryBlock({
  block,
  onToolInventorySubmit,
  onCitationActivate,
  'data-testid': testId = 'phil-block-tool-inventory',
}: PhilToolInventoryBlockProps): JSX.Element {
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const enabled = typeof onToolInventorySubmit === 'function' && !submitted;
  const resolvedAccent = resolveBlockDomainAccent(block as DomainAccentSource);
  const activeAccent = resolvedAccent ? 'var(--phil-block-accent)' : GOLD;
  const activeSoft = resolvedAccent
    ? 'var(--phil-block-accent-soft)'
    : 'color-mix(in srgb, var(--ml-color-accent-gold, #d4af37) 12%, transparent)';

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const toggle = useCallback(
    (key: string) => {
      if (!enabled) return;
      setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    },
    [enabled],
  );

  const submit = useCallback(
    (keys: readonly string[]) => {
      if (!enabled) return;
      setSubmitted(true);
      onToolInventorySubmit?.([...keys], block);
    },
    [enabled, onToolInventorySubmit, block],
  );

  return (
    <div
      data-testid={testId}
      data-accent={resolvedAccent?.domain}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        ...domainAccentStyleVars(resolvedAccent),
      }}
    >
      <div>
        <p
          style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600, color: INK, lineHeight: 1.45 }}
        >
          {block.ask}
        </p>
        {block.why && (
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: MUTED, lineHeight: 1.5 }}>
            {block.why}
          </p>
        )}
      </div>

      <div
        role="group"
        aria-label={block.ask}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      >
        {block.options.map((option) => {
          const on = selectedSet.has(option.key);
          return (
            <button
              key={option.key}
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={!enabled}
              onClick={() => toggle(option.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                // The oval. A pill reads as "pick any number of these"; a square
                // tile reads as a launcher you are meant to click through.
                borderRadius: 999,
                padding: '7px 14px 7px 10px',
                border: `1px solid ${on ? activeAccent : HAIRLINE}`,
                background: on ? activeSoft : 'transparent',
                color: INK,
                fontSize: '0.85rem',
                fontWeight: on ? 650 : 500,
                cursor: enabled ? 'pointer' : 'default',
                opacity: enabled || on ? 1 : 0.6,
              }}
            >
              <ToolMark optionKey={option.key} label={option.label} />
              {option.label}
              {on && <Check size={13} aria-hidden="true" style={{ color: activeAccent }} />}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <button
          type="button"
          disabled={!enabled || selected.length === 0}
          onClick={() => submit(selected)}
          style={{
            border: `1px solid ${activeAccent}`,
            background: 'transparent',
            color: activeAccent,
            borderRadius: 999,
            padding: '7px 16px',
            fontSize: '0.83rem',
            fontWeight: 650,
            cursor: enabled && selected.length > 0 ? 'pointer' : 'default',
            opacity: enabled && selected.length > 0 ? 1 : 0.45,
          }}
        >
          {block.actionLabel}
        </button>
        {block.noneLabel && (
          <button
            type="button"
            disabled={!enabled}
            // An empty submission, NOT a dismissal. "We run none of these" is an
            // answer the ladder needs; treating it as a cancel would read it as
            // silence and raise the same question again next visit.
            onClick={() => submit([])}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: MUTED,
              fontSize: '0.8rem',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
              cursor: enabled ? 'pointer' : 'default',
            }}
          >
            {block.noneLabel}
          </button>
        )}
      </div>

      <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
    </div>
  );
}

export default PhilToolInventoryBlock;
