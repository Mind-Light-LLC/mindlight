import React, { useEffect, useMemo, useState } from 'react';

import type { Pillar, PillarInsert, PillarUpdate } from '@api';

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
import { FIELD_LIMITS, PILLAR_COUNT_BOUNDS, slugify, validateField } from './validation';

export interface PillarsEditorProps {
  pillars: Pillar[];
  busy: boolean;
  error: string | null;
  onCreate: (payload: Omit<PillarInsert, 'nonprofit_id'>) => Promise<unknown>;
  onUpdate: (pillarId: string, patch: PillarUpdate) => Promise<unknown>;
  onArchive: (pillarId: string) => Promise<unknown>;
  onCancel: () => void;
}

interface PillarFormState {
  name: string;
  description: string;
  slug: string;
  display_order: number;
}

function emptyPillarForm(displayOrder: number): PillarFormState {
  return {
    name: '',
    description: '',
    slug: '',
    display_order: displayOrder,
  };
}

function pillarToForm(pillar: Pillar): PillarFormState {
  return {
    name: pillar.name,
    description: pillar.description ?? '',
    slug: pillar.slug,
    display_order: pillar.display_order,
  };
}

function validatePillarForm(state: PillarFormState): string | null {
  return (
    validateField(state.name, 'pillarName', { required: true, label: 'Pillar name' }) ??
    validateField(state.slug, 'pillarSlug', { required: true, label: 'Pillar slug' }) ??
    validateField(state.description, 'pillarDescription', { label: 'Pillar description' })
  );
}

function buildPillarPayload(state: PillarFormState) {
  return {
    name: state.name.trim(),
    slug: state.slug.trim() || slugify(state.name),
    description: state.description.trim() || null,
    display_order: state.display_order,
  };
}

const rowStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr auto',
  gap: '0.5rem',
  padding: '0.6rem 0',
  borderBottom: '1px solid rgba(245, 240, 225, 0.08)',
  alignItems: 'center',
};

/**
 * Inline editor for the `nonprofit_pillars` collection.
 *
 * Renders an inline row per existing pillar with an "Edit" / "Archive"
 * affordance, plus a new-pillar form. The schema spec bounds pillars at 3 to
 * 9 active rows; this editor surfaces a hint but does not hard-block (the
 * UX choice deliberately allows admins to drop below 3 briefly mid-edit).
 */
export function PillarsEditor({
  pillars,
  busy,
  error,
  onCreate,
  onUpdate,
  onArchive,
  onCancel,
}: PillarsEditorProps) {
  // Memoized so its reference is stable across renders. Previously this was
  // rebuilt every render and sat in the effect dependency array below, so a
  // `setForm` inside the effect re-triggered the effect forever — an infinite
  // render loop that pegged the CPU (and hung the PillarsEditor test). Keying
  // on `pillars` makes the effect fire only on real pillar changes.
  const active = useMemo(
    () =>
      pillars
        .filter((p) => p.archived_at === null && p.deleted_at === null)
        .sort((a, b) => a.display_order - b.display_order),
    [pillars],
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<PillarFormState>(() => emptyPillarForm(active.length * 10));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (editingId) {
      const target = active.find((p) => p.id === editingId);
      if (target) {
        setForm(pillarToForm(target));
        return;
      }
    }
    if (showAdd) {
      setForm(emptyPillarForm(active.length * 10));
    }
  }, [editingId, showAdd, active]);

  const disabledStyle = busy ? editorDisabledStyle : undefined;

  const handleSubmit = async () => {
    const validationError = validatePillarForm(form);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    const payload = buildPillarPayload(form);
    if (editingId) {
      const patch: PillarUpdate = payload;
      await onUpdate(editingId, patch);
      setEditingId(null);
    } else {
      await onCreate(payload);
      setShowAdd(false);
    }
  };

  const handleArchive = async (pillarId: string) => {
    setLocalError(null);
    await onArchive(pillarId);
  };

  const handleCancel = () => {
    setEditingId(null);
    setShowAdd(false);
    setLocalError(null);
    onCancel();
  };

  const formOpen = Boolean(editingId) || showAdd;

  return (
    <div data-testid="pillars-editor" style={editorContainerStyle}>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {active.map((pillar) => (
          <li key={pillar.id} data-testid={`pillar-row-${pillar.id}`} style={rowStyle}>
            <div>
              <strong style={{ color: 'rgba(245, 240, 225, 0.96)' }}>{pillar.name}</strong>
              {pillar.description ? (
                <p
                  style={{
                    margin: '0.2rem 0 0 0',
                    fontSize: '0.86rem',
                    color: 'rgba(225, 220, 205, 0.78)',
                  }}
                >
                  {pillar.description}
                </p>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                data-testid={`pillar-edit-${pillar.id}`}
                onClick={() => {
                  setEditingId(pillar.id);
                  setShowAdd(false);
                }}
                disabled={busy}
                style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
              >
                Edit
              </button>
              <button
                type="button"
                data-testid={`pillar-archive-${pillar.id}`}
                onClick={() => handleArchive(pillar.id)}
                disabled={busy}
                style={{ ...editorDestructiveButtonStyle, ...disabledStyle }}
              >
                Archive
              </button>
            </div>
          </li>
        ))}
      </ul>

      {!formOpen ? (
        <div style={editorButtonRowStyle}>
          <button
            type="button"
            data-testid="pillars-add-button"
            onClick={() => {
              setShowAdd(true);
              setEditingId(null);
            }}
            disabled={busy}
            style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
          >
            Add pillar
          </button>
        </div>
      ) : (
        <div data-testid="pillar-form">
          <div>
            <label style={editorLabelStyle} htmlFor="pillar-name-input">
              Name
            </label>
            <input
              id="pillar-name-input"
              data-testid="pillar-name-input"
              style={editorInputStyle}
              type="text"
              value={form.name}
              maxLength={FIELD_LIMITS.pillarName}
              onChange={(e) => {
                const next = { ...form, name: e.target.value };
                if (!editingId && !form.slug) next.slug = slugify(e.target.value);
                setForm(next);
              }}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="pillar-slug-input">
              Slug
            </label>
            <input
              id="pillar-slug-input"
              data-testid="pillar-slug-input"
              style={editorInputStyle}
              type="text"
              value={form.slug}
              maxLength={FIELD_LIMITS.pillarSlug}
              onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
              disabled={busy}
            />
          </div>
          <div>
            <label style={editorLabelStyle} htmlFor="pillar-description-input">
              Description
            </label>
            <textarea
              id="pillar-description-input"
              data-testid="pillar-description-input"
              style={editorTextareaStyle}
              value={form.description}
              maxLength={FIELD_LIMITS.pillarDescription}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              disabled={busy}
            />
          </div>
          {(localError || error) && (
            <p role="alert" data-testid="pillars-editor-error" style={editorErrorStyle}>
              {localError ?? error}
            </p>
          )}
          <div style={editorButtonRowStyle}>
            <button
              type="button"
              data-testid="pillar-form-cancel"
              onClick={handleCancel}
              disabled={busy}
              style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="pillar-form-save"
              onClick={handleSubmit}
              disabled={busy}
              style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
            >
              {busy ? 'Saving…' : editingId ? 'Save pillar' : 'Create pillar'}
            </button>
          </div>
        </div>
      )}

      <p style={editorHintStyle}>
        Aim for {PILLAR_COUNT_BOUNDS.min} to {PILLAR_COUNT_BOUNDS.max} active pillars. Archiving
        preserves history; programs keep their reference to the archived pillar.
      </p>
    </div>
  );
}
