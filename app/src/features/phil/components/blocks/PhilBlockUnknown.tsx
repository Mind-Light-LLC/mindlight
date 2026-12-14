import React from 'react';
import type { PhilBlock } from '@/types/philEnvelope';

/**
 * Generic fallback for a block whose `kind` the registry does not recognize (a
 * future kind shipped by the Edge ahead of the client). It NEVER crashes and is
 * NEVER blank: it renders a small labeled container naming the unknown kind, and
 * surfaces a plain-text body if the block happens to carry one. Mirrors the
 * card framework's unknown-kind tolerance.
 */
export interface PhilBlockUnknownProps {
  block: PhilBlock;
  'data-testid'?: string;
}

const surfaceStyle: React.CSSProperties = {
  marginTop: '0.3rem',
  padding: '0.55rem 0.75rem',
  borderRadius: 10,
  border: '1px dashed var(--ml-color-border-strong, rgba(20, 18, 13, 0.16))',
  background: 'var(--ml-color-bg-muted, rgba(20, 18, 13, 0.02))',
  fontSize: '0.78rem',
  color: 'var(--ml-color-text-muted, #78716c)',
};

/** Best-effort plain-text body for an unknown block, if it carries one. Never throws. */
function unknownBlockText(block: PhilBlock): string {
  const candidate = block as { text?: unknown; body?: unknown; markdown?: unknown };
  if (typeof candidate.text === 'string') return candidate.text;
  if (typeof candidate.body === 'string') return candidate.body;
  if (typeof candidate.markdown === 'string') return candidate.markdown;
  return '';
}

export function PhilBlockUnknown({
  block,
  'data-testid': testId = 'phil-block-unknown',
}: PhilBlockUnknownProps) {
  const kind =
    typeof (block as { kind?: unknown }).kind === 'string'
      ? (block as { kind: string }).kind
      : 'unknown';
  const text = unknownBlockText(block);
  return (
    <div style={surfaceStyle} data-testid={testId} data-block-kind={kind}>
      <span style={{ fontWeight: 700 }}>Unsupported block</span>
      <span> ({kind})</span>
      {text ? (
        <div
          style={{
            marginTop: '0.25rem',
            color: 'var(--ml-color-text-muted, #57534e)',
          }}
        >
          {text}
        </div>
      ) : null}
    </div>
  );
}
