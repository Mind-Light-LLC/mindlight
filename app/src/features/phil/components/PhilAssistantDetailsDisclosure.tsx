import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { PhilToolsHandoffsBlock } from './PhilToolsHandoffsBlock';
import ReasoningSummaryCard from './ReasoningSummaryCard';
import { LamExecutionSummary } from './LamExecutionSummary';
import { parsePhilReasoningSummary } from './philReasoningSummary';
import { isOperatorChromeEnabled } from './phil-chat-messages/philQuietChrome';
import type { PhilMessage } from '../types';

type PhilAssistantDetailsDisclosureProps = {
  msg: PhilMessage;
  /** Operator/debug opt-in for internal chrome. Defaults to the env flag. */
  operatorChrome?: boolean;
};

export function PhilAssistantDetailsDisclosure({
  msg,
  operatorChrome = isOperatorChromeEnabled(),
}: PhilAssistantDetailsDisclosureProps) {
  // Closed by default for everyone. Internal reasoning and tool traces only
  // surface behind the explicit operator flag, never on a plain end-user turn.
  const [open, setOpen] = useState(false);

  const toolTraceLen = Array.isArray(msg.toolTrace) ? msg.toolTrace.length : 0;
  const researchLen = Array.isArray(msg.researchTrace) ? msg.researchTrace.length : 0;
  const phaseSummaryRaw = msg.phaseSummary;
  const phaseLen = Array.isArray(phaseSummaryRaw) ? phaseSummaryRaw.length : 0;

  // Per-turn diagnostic strip. Written on every live v3 turn by
  // buildPhilTurnMetaFromDataMeta / spreadPhilTurnMetaFields. Old persisted
  // messages still carry the pre-rename `philV2Meta` key, so read both.
  const rawTurnMeta = msg.philTurnMeta ?? msg.philV2Meta;
  const turnMeta =
    rawTurnMeta && typeof rawTurnMeta === 'object' && !Array.isArray(rawTurnMeta)
      ? (rawTurnMeta as {
          memoryCount?: number;
          responseKind?: string;
          correlationId?: string;
          researchTraceCount?: number;
        })
      : null;

  const hasToolChrome = operatorChrome && (toolTraceLen > 0 || researchLen > 0 || phaseLen > 0);
  // `PhilMessage` carries an index signature, so this arrives as `unknown`.
  // Narrow it once, here, and hand the card a declared shape.
  const reasoningSummary = parsePhilReasoningSummary(msg.reasoningSummary);
  const hasReasoning = operatorChrome && Boolean(reasoningSummary);
  const hasLamReceipt = Boolean(msg.lamExecution);
  // Operator-gated: turnMeta is written on every live v3 turn, so without this gate
  // the "Show details" button would appear on every turn and leak internal
  // diagnostics (correlationId / memoryCount) to nonprofit users.
  const hasContextStrip = Boolean(
    operatorChrome &&
    turnMeta &&
    (turnMeta.memoryCount !== undefined ||
      turnMeta.responseKind ||
      turnMeta.correlationId ||
      turnMeta.researchTraceCount !== undefined),
  );

  const hasAnything = hasToolChrome || hasReasoning || hasLamReceipt || hasContextStrip;

  if (!hasAnything) return null;

  const label = open ? 'Hide details' : 'Show details';

  return (
    <div style={{ marginTop: '0.35rem', width: '100%' }}>
      <button
        type="button"
        data-testid="phil-assistant-details-toggle"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          padding: '0.15rem 0',
          fontSize: '0.72rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-muted, #64748b)',
        }}
      >
        {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
        {label}
      </button>
      {open ? (
        <div style={{ marginTop: '0.35rem' }}>
          {hasToolChrome ? (
            <PhilToolsHandoffsBlock
              toolTrace={msg.toolTrace}
              researchTrace={msg.researchTrace}
              phaseSummary={msg.phaseSummary}
            />
          ) : null}
          {hasContextStrip && turnMeta ? (
            <div
              style={{
                marginTop: '0.35rem',
                fontSize: '0.72rem',
                color: 'var(--ml-color-text-muted, #64748b)',
                lineHeight: 1.45,
              }}
              data-testid="phil-turn-context-strip"
            >
              {turnMeta.memoryCount !== undefined
                ? `Org memory entries injected into this turn: ${turnMeta.memoryCount}. `
                : null}
              {turnMeta.researchTraceCount !== undefined
                ? `Research context rows: ${turnMeta.researchTraceCount}. `
                : null}
              {turnMeta.responseKind && turnMeta.responseKind !== 'model'
                ? `Reply kind: ${turnMeta.responseKind}. `
                : null}
              {turnMeta.correlationId
                ? `Correlation: ${turnMeta.correlationId.slice(0, 8)}…`
                : null}
            </div>
          ) : null}
          {/*
           * Citations are surfaced by `PhilInlineCitations` beneath the answer,
           * so `ReasoningSummaryCard` no longer accepts `sourceCitations`;
           * the disclosure only shows the reasoning summary now.
           */}
          {hasReasoning ? <ReasoningSummaryCard reasoningSummary={reasoningSummary} /> : null}
          <LamExecutionSummary lamExecution={msg.lamExecution} />
        </div>
      ) : null}
    </div>
  );
}
