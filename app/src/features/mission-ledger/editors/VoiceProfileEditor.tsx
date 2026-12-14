import React, { useEffect, useState } from 'react';

import type { VoiceProfile, VoiceProfileUpdate } from '@api';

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
import { FIELD_LIMITS, validateField } from './validation';

export interface VoiceProfileEditorProps {
  voiceProfile: VoiceProfile | null;
  busy: boolean;
  error: string | null;
  onSave: (patch: VoiceProfileUpdate, existing: VoiceProfile | null) => Promise<unknown>;
  onCancel: () => void;
}

interface VoiceFormState {
  tone: string;
  style_notes: string;
  do_examples: string[];
  dont_examples: string[];
}

type VoiceExample = { text?: string; label?: string };

function readExamples(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      if (entry && typeof entry === 'object') {
        const candidate = entry as VoiceExample;
        return candidate.text ?? candidate.label ?? '';
      }
      return '';
    })
    .filter((entry) => entry.trim().length > 0);
}

function toFormState(voice: VoiceProfile | null): VoiceFormState {
  return {
    tone: voice?.tone ?? '',
    style_notes: voice?.style_notes ?? '',
    do_examples: readExamples(voice?.do_examples ?? []),
    dont_examples: readExamples(voice?.dont_examples ?? []),
  };
}

function buildPatch(state: VoiceFormState): VoiceProfileUpdate {
  const captured_at = new Date().toISOString();
  return {
    tone: state.tone.trim() || null,
    style_notes: state.style_notes.trim() || null,
    do_examples: state.do_examples.map((text) => ({ text, captured_at })),
    dont_examples: state.dont_examples.map((text) => ({ text, captured_at })),
  };
}

function validateVoiceForm(state: VoiceFormState): string | null {
  const tone = validateField(state.tone, 'voiceTone', { label: 'Voice tone' });
  if (tone) return tone;
  const notes = validateField(state.style_notes, 'voiceStyleNotes', {
    label: 'Voice style notes',
  });
  if (notes) return notes;
  for (const example of state.do_examples) {
    const err = validateField(example, 'voiceExample', { label: 'Do example' });
    if (err) return err;
  }
  for (const example of state.dont_examples) {
    const err = validateField(example, 'voiceExample', { label: "Don't example" });
    if (err) return err;
  }
  return null;
}

interface ExampleListProps {
  testIdPrefix: string;
  label: string;
  values: string[];
  busy: boolean;
  onChange: (values: string[]) => void;
}

function ExampleList({ testIdPrefix, label, values, busy, onChange }: ExampleListProps) {
  const disabledStyle = busy ? editorDisabledStyle : undefined;
  return (
    <div>
      <label style={editorLabelStyle}>{label}</label>
      {values.map((value, index) => (
        <div
          key={`${testIdPrefix}-${index}`}
          style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.5rem' }}
        >
          <input
            data-testid={`${testIdPrefix}-input-${index}`}
            style={editorInputStyle}
            type="text"
            value={value}
            maxLength={FIELD_LIMITS.voiceExample}
            onChange={(e) => {
              const next = [...values];
              next[index] = e.target.value;
              onChange(next);
            }}
            disabled={busy}
          />
          <button
            type="button"
            data-testid={`${testIdPrefix}-remove-${index}`}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
            disabled={busy}
            style={{ ...editorDestructiveButtonStyle, ...disabledStyle }}
          >
            Remove
          </button>
        </div>
      ))}
      <div style={editorButtonRowStyle}>
        <button
          type="button"
          data-testid={`${testIdPrefix}-add`}
          onClick={() => onChange([...values, ''])}
          disabled={busy}
          style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
        >
          Add line
        </button>
      </div>
    </div>
  );
}

/**
 * Inline editor for `nonprofit_voice_profile`. Admin-only by RLS; the parent
 * already gates rendering of this editor on `viewerRole === 'admin'`.
 */
export function VoiceProfileEditor({
  voiceProfile,
  busy,
  error,
  onSave,
  onCancel,
}: VoiceProfileEditorProps) {
  const [form, setForm] = useState<VoiceFormState>(() => toFormState(voiceProfile));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setForm(toFormState(voiceProfile));
    setLocalError(null);
  }, [voiceProfile]);

  const handleSave = async () => {
    const validationError = validateVoiceForm(form);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    await onSave(buildPatch(form), voiceProfile);
  };

  const disabledStyle = busy ? editorDisabledStyle : undefined;

  return (
    <div data-testid="voice-profile-editor" style={editorContainerStyle}>
      <div>
        <label style={editorLabelStyle} htmlFor="voice-tone-input">
          Tone
        </label>
        <input
          id="voice-tone-input"
          data-testid="voice-tone-input"
          style={editorInputStyle}
          type="text"
          value={form.tone}
          maxLength={FIELD_LIMITS.voiceTone}
          onChange={(e) => setForm({ ...form, tone: e.target.value })}
          disabled={busy}
        />
      </div>
      <div>
        <label style={editorLabelStyle} htmlFor="voice-style-notes-input">
          Style notes
        </label>
        <textarea
          id="voice-style-notes-input"
          data-testid="voice-style-notes-input"
          style={editorTextareaStyle}
          value={form.style_notes}
          maxLength={FIELD_LIMITS.voiceStyleNotes}
          onChange={(e) => setForm({ ...form, style_notes: e.target.value })}
          disabled={busy}
        />
      </div>

      <ExampleList
        testIdPrefix="voice-do-example"
        label="Do examples"
        values={form.do_examples}
        busy={busy}
        onChange={(next) => setForm({ ...form, do_examples: next })}
      />

      <ExampleList
        testIdPrefix="voice-dont-example"
        label="Don't examples"
        values={form.dont_examples}
        busy={busy}
        onChange={(next) => setForm({ ...form, dont_examples: next })}
      />

      {(localError || error) && (
        <p role="alert" data-testid="voice-editor-error" style={editorErrorStyle}>
          {localError ?? error}
        </p>
      )}
      <p style={editorHintStyle}>
        Do / don&apos;t examples are admin-only. They never appear in volunteer or donor surfaces.
      </p>

      <div style={editorButtonRowStyle}>
        <button
          type="button"
          data-testid="voice-editor-cancel"
          onClick={onCancel}
          disabled={busy}
          style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
        >
          Cancel
        </button>
        <button
          type="button"
          data-testid="voice-editor-save"
          onClick={handleSave}
          disabled={busy}
          style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
        >
          {busy ? 'Saving…' : 'Save voice profile'}
        </button>
      </div>
    </div>
  );
}
