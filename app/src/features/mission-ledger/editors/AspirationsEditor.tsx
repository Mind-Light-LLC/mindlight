import React, { useEffect, useState } from 'react';

import CustomSelect from '@components/ui/CustomSelect';
import type { Aspiration, AspirationInsert, AspirationUpdate, Pillar } from '@api';

import {
  editorButtonRowStyle,
  editorContainerStyle,
  editorDestructiveButtonStyle,
  editorDisabledStyle,
  editorErrorStyle,
  editorHintStyle,
  editorInputStyle,
  editorLabelStyle,
  editorPrimaryButtonStyle,
  editorSecondaryButtonStyle,
  editorTextareaStyle,
} from './editorStyles';
import { FIELD_LIMITS } from './validation';
import {
  aspirationToForm,
  buildAspirationPayload,
  emptyAspirationForm,
  validateAspirationForm,
  type AspirationFormState,
} from './aspirationFormState';

export interface AspirationsEditorProps {
  aspirations: Aspiration[];
  pillars: Pillar[];
  busy: boolean;
  error: string | null;
  onCreate: (payload: Omit<AspirationInsert, 'nonprofit_id'>) => Promise<unknown>;
  onUpdate: (aspirationId: string, patch: AspirationUpdate) => Promise<unknown>;
  onRetire: (aspirationId: string) => Promise<unknown>;
  onCancel: () => void;
}

const rowStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr auto',
  gap: '0.5rem',
  padding: '0.6rem 0',
  borderBottom: '1px solid rgba(245, 240, 225, 0.08)',
  alignItems: 'center',
};

const selectStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.55rem 0.75rem',
  borderRadius: '8px',
  border: '1px solid rgba(245, 240, 225, 0.12)',
  background: 'rgba(20, 18, 12, 0.45)',
  color: 'rgba(245, 240, 225, 0.96)',
  fontSize: '0.92rem',
};

/**
 * Inline editor for `nonprofit_aspirations`. Each row shows headline + horizon
 * with edit + retire affordances. `pillar_id` is optional per the schema
 * (cross-cutting aspirations are allowed and surface in the read-only view).
 */
export function AspirationsEditor({
  aspirations,
  pillars,
  busy,
  error,
  onCreate,
  onUpdate,
  onRetire,
  onCancel,
}: AspirationsEditorProps) {
  const active = aspirations.filter((a) => a.retired_at === null && a.deleted_at === null);
  const activePillars = pillars.filter((p) => p.archived_at === null && p.deleted_at === null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<AspirationFormState>(emptyAspirationForm);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (editingId) {
      const target = active.find((a) => a.id === editingId);
      if (target) {
        setForm(aspirationToForm(target));
        return;
      }
    }
    if (showAdd) {
      setForm(emptyAspirationForm());
    }
  }, [editingId, showAdd, active]);

  const disabledStyle = busy ? editorDisabledStyle : undefined;

  const handleSubmit = async () => {
    const validationError = validateAspirationForm(form);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    const payload = buildAspirationPayload(form);
    if (editingId) {
      await onUpdate(editingId, payload);
      setEditingId(null);
    } else {
      await onCreate(payload);
      setShowAdd(false);
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setShowAdd(false);
    setLocalError(null);
    onCancel();
  };

  const formOpen = Boolean(editingId) || showAdd;

  return (
    <div data-testid="aspirations-editor" style={editorContainerStyle}>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {active.map((aspiration) => (
          <li key={aspiration.id} data-testid={`aspiration-row-${aspiration.id}`} style={rowStyle}>
            <div>
              <strong style={{ color: 'rgba(245, 240, 225, 0.96)' }}>{aspiration.title}</strong>
              {aspiration.target_horizon ? (
                <span
                  style={{
                    marginLeft: '0.4rem',
                    fontSize: '0.82rem',
                    color: 'rgba(225, 220, 205, 0.55)',
                  }}
                >
                  ({aspiration.target_horizon})
                </span>
              ) : null}
              {aspiration.description ? (
                <p
                  style={{
                    margin: '0.2rem 0 0 0',
                    fontSize: '0.86rem',
                    color: 'rgba(225, 220, 205, 0.78)',
                  }}
                >
                  {aspiration.description}
                </p>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                data-testid={`aspiration-edit-${aspiration.id}`}
                onClick={() => {
                  setEditingId(aspiration.id);
                  setShowAdd(false);
                }}
                disabled={busy}
                style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
              >
                Edit
              </button>
              <button
                type="button"
                data-testid={`aspiration-retire-${aspiration.id}`}
                onClick={() => onRetire(aspiration.id)}
                disabled={busy}
                style={{ ...editorDestructiveButtonStyle, ...disabledStyle }}
              >
                Retire
              </button>
            </div>
          </li>
        ))}
      </ul>

      {!formOpen ? (
        <div style={editorButtonRowStyle}>
          <button
            type="button"
            data-testid="aspirations-add-button"
            onClick={() => {
              setShowAdd(true);
              setEditingId(null);
            }}
            disabled={busy}
            style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
          >
            Add aspiration
          </button>
        </div>
      ) : (
        <div data-testid="aspiration-form">
          <div>
            <label style={editorLabelStyle} htmlFor="aspiration-title-input">
              Title
            </label>
            <input
              id="aspiration-title-input"
              data-testid="aspiration-title-input"
              style={editorInputStyle}
              type="text"
              value={form.title}
              maxLength={FIELD_LIMITS.aspirationTitle}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="aspiration-description-input">
              Description
            </label>
            <textarea
              id="aspiration-description-input"
              data-testid="aspiration-description-input"
              style={editorTextareaStyle}
              value={form.description}
              maxLength={FIELD_LIMITS.aspirationDescription}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="aspiration-metric-input">
              Metric (how you measure progress)
            </label>
            <input
              id="aspiration-metric-input"
              data-testid="aspiration-metric-input"
              style={editorInputStyle}
              type="text"
              value={form.metric}
              maxLength={FIELD_LIMITS.aspirationMetric}
              onChange={(e) => setForm({ ...form, metric: e.target.value })}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="aspiration-horizon-input">
              Target horizon (e.g. &ldquo;by 2028&rdquo;)
            </label>
            <input
              id="aspiration-horizon-input"
              data-testid="aspiration-horizon-input"
              style={editorInputStyle}
              type="text"
              value={form.target_horizon}
              maxLength={FIELD_LIMITS.aspirationHorizon}
              onChange={(e) => setForm({ ...form, target_horizon: e.target.value })}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="aspiration-pillar-select">
              Pillar (optional)
            </label>
            <CustomSelect
              id="aspiration-pillar-select"
              data-testid="aspiration-pillar-select"
              style={selectStyle}
              value={form.pillar_id}
              onChange={(e) => setForm({ ...form, pillar_id: e.target.value })}
              disabled={busy}
            >
              <option value="">— No pillar (cross-cutting) —</option>
              {activePillars.map((pillar) => (
                <option key={pillar.id} value={pillar.id}>
                  {pillar.name}
                </option>
              ))}
            </CustomSelect>
          </div>
          {(localError || error) && (
            <p role="alert" data-testid="aspirations-editor-error" style={editorErrorStyle}>
              {localError ?? error}
            </p>
          )}
          <div style={editorButtonRowStyle}>
            <button
              type="button"
              data-testid="aspiration-form-cancel"
              onClick={handleCancel}
              disabled={busy}
              style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="aspiration-form-save"
              onClick={handleSubmit}
              disabled={busy}
              style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
            >
              {busy ? 'Saving…' : editingId ? 'Save aspiration' : 'Create aspiration'}
            </button>
          </div>
        </div>
      )}

      <p style={editorHintStyle}>
        Aspirations may ladder up to a pillar or stand alone as cross-cutting north stars.
      </p>
    </div>
  );
}
