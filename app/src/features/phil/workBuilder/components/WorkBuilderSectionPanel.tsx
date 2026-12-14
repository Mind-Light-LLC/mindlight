import React from 'react';
import type { PhilWorkBuilderSection } from '../types';
import { WorkBuilderFieldRenderer } from './WorkBuilderFieldRenderer';

type WorkBuilderSectionPanelProps = {
  section: PhilWorkBuilderSection;
  values: Record<string, string>;
  onChange: (fieldId: string, value: string) => void;
};

export function WorkBuilderSectionPanel({
  section,
  values,
  onChange,
}: WorkBuilderSectionPanelProps) {
  return (
    <section style={{ display: 'grid', gap: '0.85rem' }}>
      <div>
        <h3
          style={{
            margin: 0,
            color: 'var(--ml-color-text-primary, #111827)',
            fontSize: '1rem',
          }}
        >
          {section.title}
        </h3>
        {section.description ? (
          <p
            style={{
              margin: '0.25rem 0 0',
              color: 'var(--ml-color-text-muted, #64748b)',
              fontSize: '0.78rem',
            }}
          >
            {section.description}
          </p>
        ) : null}
      </div>
      {section.fields.map((field) => (
        <WorkBuilderFieldRenderer
          key={field.id}
          field={field}
          value={values[field.id] ?? ''}
          onChange={onChange}
        />
      ))}
    </section>
  );
}
