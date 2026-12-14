/**
 * Table and document-diff composable review views for Phil schema cards.
 * Re-exported from `PhilSchemaCardRenderer.tsx`.
 *
 * Zero `.css` files, zero raw hex literals, zero direct mutations, zero `any`.
 */

import React from 'react';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { SchemaCardFrame } from './SchemaCardFrame';
import { schemaInputStyle } from './SchemaEditableField';
import {
  buildInitialFieldValues,
  type PhilSchemaCardModel,
  type SchemaCardFieldMap,
  type SchemaCardFieldValue,
} from './schemaCardTypes';

export interface SchemaCardSharedProps {
  error?: string | null;
  allowConfirm?: boolean;
  onFieldChange?: (key: string, value: SchemaCardFieldValue, model: PhilSchemaCardModel) => void;
  onConfirm?: (values: SchemaCardFieldMap, model: PhilSchemaCardModel) => void | Promise<void>;
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  onActivateCitation?: (citationId: string) => void;
  'data-testid'?: string;
}

export interface DataTableCardProps extends SchemaCardSharedProps {
  model: PhilSchemaCardModel;
}

export interface DocumentDiffCardProps extends SchemaCardSharedProps {
  model: PhilSchemaCardModel;
  confirmLabel?: string;
}

export function useEditableSchemaValues(
  model: PhilSchemaCardModel,
  onFieldChange?: SchemaCardSharedProps['onFieldChange'],
) {
  const [values, setValues] = React.useState<SchemaCardFieldMap>(() =>
    buildInitialFieldValues(model),
  );
  React.useEffect(() => {
    setValues(buildInitialFieldValues(model));
  }, [model]);
  const updateField = React.useCallback(
    (key: string, next: SchemaCardFieldValue) => {
      setValues((prev) => ({ ...prev, [key]: next }));
      onFieldChange?.(key, next, model);
    },
    [model, onFieldChange],
  );
  return { values, updateField };
}

const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '0.4rem 0.5rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-muted)',
  borderBottom: '1px solid var(--ml-color-border-strong)',
};

const tdStyle: React.CSSProperties = {
  padding: '0.45rem 0.5rem',
  color: 'var(--ml-color-text-primary)',
  borderBottom: '1px solid var(--ml-color-border-subtle)',
};

export function DataTableCard({
  model,
  error,
  allowConfirm = true,
  onConfirm,
  onNavigate,
  onActivateCitation,
  'data-testid': testId = 'schema-card-data-table',
}: DataTableCardProps) {
  const columns = model.table?.columns ?? [];
  const rows = model.table?.rows ?? [];

  return (
    <SchemaCardFrame
      model={model}
      testId={testId}
      error={error}
      emptyMessage={rows.length === 0 ? 'No matching records in this table.' : null}
      confirmLabel={onConfirm ? 'Confirm selection' : null}
      submittedLabel="Selection confirmed"
      allowConfirm={allowConfirm}
      onConfirm={onConfirm ? () => onConfirm({}, model) : undefined}
      onNavigate={onNavigate}
      onActivateCitation={onActivateCitation}
    >
      <div style={{ overflowX: 'auto' }}>
        <table
          aria-label={model.title}
          style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}
          data-testid="schema-card-table"
        >
          {columns.length > 0 ? (
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col} scope="col" style={thStyle}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={`row-${rIdx}`}>
                {row.map((cell, cIdx) => (
                  <td key={`cell-${rIdx}-${cIdx}`} style={tdStyle}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SchemaCardFrame>
  );
}

export function DocumentDiffCard({
  model,
  error,
  allowConfirm = true,
  confirmLabel = 'Confirm revision',
  onFieldChange,
  onConfirm,
  onNavigate,
  onActivateCitation,
  'data-testid': testId = 'schema-card-document-diff',
}: DocumentDiffCardProps) {
  const { values, updateField } = useEditableSchemaValues(model, onFieldChange);
  const beforeText = model.diff?.beforeText ?? '';
  const proposedText = String(values.afterText ?? model.diff?.afterText ?? '');
  const sectionLabel = model.diff?.sectionLabel ?? 'Proposed text';
  const isEmpty = !beforeText && !proposedText && model.fields.length === 0;
  const diffId = `phil-schema-diff-${model.id}`;

  return (
    <SchemaCardFrame
      model={model}
      testId={testId}
      error={error}
      emptyMessage={isEmpty ? 'No document changes staged for review.' : null}
      confirmLabel={onConfirm ? confirmLabel : null}
      submittedLabel="Proposal submitted for approval"
      allowConfirm={allowConfirm}
      onConfirm={onConfirm ? () => onConfirm(values, model) : undefined}
      onNavigate={onNavigate}
      onActivateCitation={onActivateCitation}
    >
      {beforeText ? (
        <div style={{ marginBottom: '0.6rem' }}>
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-muted)',
              marginBottom: '0.2rem',
            }}
          >
            Current text
          </div>
          <div
            data-testid="schema-card-diff-before"
            style={{
              padding: '0.45rem 0.55rem',
              borderRadius: 8,
              border: '1px solid var(--ml-color-border-subtle)',
              color: 'var(--ml-color-text-muted)',
              fontSize: '0.8rem',
              lineHeight: 1.45,
            }}
          >
            {beforeText}
          </div>
        </div>
      ) : null}
      <div>
        <label
          htmlFor={diffId}
          style={{
            display: 'block',
            fontSize: '0.74rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary)',
            marginBottom: '0.25rem',
          }}
        >
          {sectionLabel}
        </label>
        <textarea
          id={diffId}
          rows={3}
          value={proposedText}
          disabled={!allowConfirm}
          onChange={(e) => updateField('afterText', e.target.value)}
          data-testid="schema-card-diff-after"
          style={{ ...schemaInputStyle, resize: 'vertical' }}
        />
      </div>
    </SchemaCardFrame>
  );
}
