import { useState, type CSSProperties } from 'react';
import { Check, X } from 'lucide-react';
import { intelligenceApi } from '@api';
import Checkbox from '@components/ui/Checkbox';
import DatePicker from '@components/ui/DatePicker';
import { GlassButton } from '@components/ui/glass';
import {
  stagedDraftValue,
  stagedEdits,
  type StagedDraftValue,
  type StagedField,
} from './stagedFields';
import type { AgentTaskRecord } from './types';

/**
 * Edit on a pending proposal: correct its staged values in place (a misread
 * amount, a vendor name) and save. The proposal is NOT withdrawn: it stays
 * waiting for the same approver, now carrying the corrected values, and the
 * server records who changed what (`work-item-edit-args`). The server re-runs
 * the staging validators, so a value staging would refuse is refused here too,
 * and its reason is shown on the editor.
 */

export interface StagedFieldsEditorProps {
  record: AgentTaskRecord;
  fields: readonly StagedField[];
  /** Called after a successful save with the line to show the person. */
  onSaved: (notice: string) => void;
  onCancel: () => void;
}

const MUTED = 'var(--ml-color-text-muted)';
const DANGER = 'var(--ml-color-danger-ink, #b45309)';
const wrapStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  margin: '0.35rem 0 0',
  padding: '0.75rem',
  borderRadius: '0.75rem',
  background: 'var(--ml-color-surface-card)',
  border: '1px solid var(--ml-color-border-subtle)',
};
const labelStyle: CSSProperties = { fontSize: '0.72rem', fontWeight: 700, color: MUTED };
const inputStyle: CSSProperties = {
  width: '100%',
  fontSize: '0.82rem',
  padding: '0.4rem 0.5rem',
  borderRadius: 8,
  border: '1px solid var(--ml-color-border-strong)',
  background: 'transparent',
  color: 'var(--ml-color-text-primary)',
};
const errorStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.72rem',
  fontWeight: 600,
  color: DANGER,
};

const fieldId = (rowId: string, key: string) => `staged-edit-${rowId}-${key}`;

const errorText = (error: unknown): string =>
  error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : 'Could not save those changes. Refresh and try again.';

export function StagedFieldsEditor(props: StagedFieldsEditorProps): JSX.Element {
  const { record, fields, onSaved, onCancel } = props;
  const [draft, setDraft] = useState<Record<string, StagedDraftValue>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, stagedDraftValue(f)])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (key: string, value: StagedDraftValue) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const onSave = async () => {
    if (saving) return;
    setRefusal(null);
    const result = stagedEdits(fields, draft);
    if (result.ok === false) {
      setErrors(result.errors);
      return;
    }
    if (Object.keys(result.edits).length === 0) {
      setRefusal('Nothing changed yet. Edit a value, then save.');
      return;
    }
    setSaving(true);
    try {
      const res = await intelligenceApi.editWorkItemArgs({
        workItemId: record.sourceRowId,
        edits: result.edits,
        expectedEntityVersion: record.entityVersion,
      });
      if (res.error) {
        setRefusal(errorText(res.error));
        return;
      }
      onSaved(`Saved your changes to "${record.title}". It still needs approval.`);
    } catch (err) {
      setRefusal(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      style={wrapStyle}
      aria-label={`Edit values: ${record.title}`}
      data-testid={`staged-edit-${record.sourceRowId}`}
      onSubmit={(e) => {
        e.preventDefault();
        void onSave();
      }}
    >
      {fields.map((field) => {
        const id = fieldId(record.sourceRowId, field.key);
        const value = draft[field.key];
        const error = errors[field.key];
        const common = {
          id,
          'aria-invalid': error ? true : undefined,
          style: error ? { ...inputStyle, borderColor: DANGER } : inputStyle,
        };
        return (
          <div key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            <label htmlFor={id} style={labelStyle}>
              {field.label}
            </label>
            {field.type === 'checkbox' ? (
              <Checkbox
                id={id}
                name={field.key}
                checked={value === true}
                onChange={(e) => set(field.key, e.target.checked)}
              />
            ) : field.type === 'textarea' ? (
              <textarea
                {...common}
                rows={3}
                value={String(value ?? '')}
                onChange={(e) => set(field.key, e.target.value)}
              />
            ) : field.type === 'date' ? (
              <DatePicker
                id={id}
                aria-label={field.label}
                value={typeof value === 'string' ? value : ''}
                onChange={(next) => set(field.key, next)}
              />
            ) : (
              <input
                {...common}
                type="text"
                inputMode={field.type === 'number' ? 'decimal' : undefined}
                value={String(value ?? '')}
                onChange={(e) => set(field.key, e.target.value)}
              />
            )}
            {error ? (
              <p role="alert" style={errorStyle}>
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
      {refusal ? (
        <p role="alert" style={errorStyle}>
          {refusal}
        </p>
      ) : null}
      <p style={{ margin: 0, fontSize: '0.72rem', color: MUTED }}>
        Saving keeps this waiting for the same approver. Nothing runs until it is approved.
      </p>
      <span style={{ display: 'inline-flex', gap: '0.45rem' }}>
        <GlassButton size="sm" tone="gold" type="submit" disabled={saving}>
          <Check size={14} aria-hidden /> {saving ? 'Saving' : 'Save changes'}
        </GlassButton>
        <GlassButton size="sm" tone="clear" disabled={saving} onClick={onCancel}>
          <X size={14} aria-hidden /> Cancel
        </GlassButton>
      </span>
    </form>
  );
}
