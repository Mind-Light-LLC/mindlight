import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import type { PhilWorkBuilderDefinition } from '../types';

type WorkBuilderWritePreviewProps = {
  definition: PhilWorkBuilderDefinition;
  missingRequiredFieldIds: string[];
};

export function WorkBuilderWritePreview({
  definition,
  missingRequiredFieldIds,
}: WorkBuilderWritePreviewProps) {
  const ready = missingRequiredFieldIds.length === 0;
  const rows =
    definition.objectType === 'program'
      ? ['programs: 1 draft row', 'approval work item: 1', 'source document context: attached']
      : [`${definition.objectType}: draft action`];

  return (
    <aside
      style={{
        borderRadius: 16,
        border: '1px solid rgba(15,23,42,0.08)',
        background: String(neutralGlass().background),
        padding: '0.9rem',
        display: 'grid',
        gap: '0.65rem',
      }}
    >
      <div
        style={{
          fontSize: '0.74rem',
          fontWeight: 900,
          color: 'var(--ml-color-text-muted, #111827)',
        }}
      >
        Write preview
      </div>
      <div
        style={{
          fontSize: '0.76rem',
          color: ready
            ? 'var(--ml-color-success-ink, #166534)'
            : 'var(--ml-color-danger-ink, #b45309)',
          fontWeight: 800,
        }}
      >
        {ready
          ? 'Ready to queue for approval'
          : `${missingRequiredFieldIds.length} required field(s) missing`}
      </div>
      <ul
        style={{
          margin: 0,
          paddingLeft: '1rem',
          fontSize: '0.74rem',
          color: 'var(--ml-color-text-muted, #64748b)',
        }}
      >
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
    </aside>
  );
}
