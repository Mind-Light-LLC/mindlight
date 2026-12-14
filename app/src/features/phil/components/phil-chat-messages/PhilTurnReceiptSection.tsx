import React from 'react';
import { receiptRecordTotal, type PhilTurnReceipt } from '../../runtime/philTurnReceipt';

/**
 * The completed turn's receipt, behind "Show thinking": what Phil was offered,
 * what it called, how many records each read fed it, and, on a handback, which
 * specialist stepped back and its own reason. Read-only copy over the envelope
 * receipt the runtime stamped; nothing here is derived from the answer text.
 *
 * Four lines at most, each present only when it has something to say:
 *   - "Read 7 records across 3 reads" with a per-tool breakdown,
 *   - "Offered 12 tools, called ..." (or "called none"),
 *   - "<specialist> stepped back: <reason>" when assist answered on a handback,
 *   - "Phil Grants handled this" when a named sub-agent did the work.
 * A turn with no receipt renders nothing (the caller passes null).
 */

const MUTED = 'var(--ml-color-text-muted, #475569)';
const INK = 'var(--ml-color-text-primary, #1f2937)';
const LINE: React.CSSProperties = {
  fontSize: '0.72rem',
  lineHeight: 1.45,
  color: MUTED,
  margin: 0,
};

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * The tool as a plain noun (`list_awarded_grants` -> `list awarded grants`). Not
 * `friendlyToolLabel`: that carries the live progress tense ("reading your
 * finances"), which reads wrong after "called".
 */
function toolNoun(name: string): string {
  return name.trim().replace(/[_-]+/g, ' ').toLowerCase();
}

export function PhilTurnReceiptSection({ receipt }: { receipt: PhilTurnReceipt }) {
  const called = receipt.toolsCalled.length;
  const offered = receipt.toolsOffered.length;
  const total = receiptRecordTotal(receipt);
  const reads = receipt.recordsConsulted;

  return (
    <div
      data-testid="phil-turn-receipt"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', width: '100%' }}
    >
      {reads.length > 0 ? (
        <p style={LINE} data-testid="phil-turn-receipt-records">
          <span style={{ color: INK, fontWeight: 600 }}>
            Read {pluralize(total, 'record')} across {pluralize(reads.length, 'read')}
          </span>
          {': '}
          {reads.map((entry, index) => (
            <span key={`${entry.tool}-${index}`}>
              {index > 0 ? ', ' : ''}
              {toolNoun(entry.tool)} ({entry.records})
            </span>
          ))}
        </p>
      ) : null}
      {offered > 0 || called > 0 ? (
        <p style={LINE} data-testid="phil-turn-receipt-tools">
          Offered {pluralize(offered, 'tool')}, called{' '}
          {called === 0 ? 'none' : receipt.toolsCalled.map(toolNoun).join(', ')}
        </p>
      ) : null}
      {receipt.subAgent ? (
        <p style={LINE} data-testid="phil-turn-receipt-subagent">
          <span style={{ color: INK, fontWeight: 600 }}>
            {receipt.subAgent.label}{' '}
            {receipt.subAgent.finished ? 'handled this' : 'could not finish this'}
          </span>
        </p>
      ) : null}
      {receipt.handback ? (
        <p style={LINE} data-testid="phil-turn-receipt-handback">
          <span style={{ color: INK, fontWeight: 600 }}>
            {toolNoun(receipt.handback.skill)} stepped back
          </span>
          {': '}
          {receipt.handback.reason}
        </p>
      ) : null}
    </div>
  );
}
