import React, { useEffect, useState } from 'react';

import type { Mission, MissionUpdate } from '@api';

import {
  editorButtonRowStyle,
  editorContainerStyle,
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

export interface MissionEditorProps {
  mission: Mission | null;
  busy: boolean;
  error: string | null;
  onSave: (patch: MissionUpdate, existing: Mission | null) => Promise<unknown>;
  onCancel: () => void;
}

interface MissionFormState {
  mission_statement: string;
  vision_statement: string;
  theory_of_change: string;
  primary_population: string;
  problem_statement: string;
  geographic_scope: string;
}

function toFormState(mission: Mission | null): MissionFormState {
  return {
    mission_statement: mission?.mission_statement ?? '',
    vision_statement: mission?.vision_statement ?? '',
    theory_of_change: mission?.theory_of_change ?? '',
    primary_population: mission?.primary_population ?? '',
    problem_statement: mission?.problem_statement ?? '',
    geographic_scope: mission?.geographic_scope ?? '',
  };
}

function buildPatch(state: MissionFormState): MissionUpdate {
  return {
    mission_statement: state.mission_statement.trim() || null,
    vision_statement: state.vision_statement.trim() || null,
    theory_of_change: state.theory_of_change.trim() || null,
    primary_population: state.primary_population.trim() || null,
    problem_statement: state.problem_statement.trim() || null,
    geographic_scope: state.geographic_scope.trim() || null,
  };
}

function firstValidationError(state: MissionFormState): string | null {
  return (
    validateField(state.mission_statement, 'missionStatement', { label: 'Mission statement' }) ??
    validateField(state.vision_statement, 'visionStatement', { label: 'Vision statement' }) ??
    validateField(state.theory_of_change, 'theoryOfChange', { label: 'Theory of change' }) ??
    validateField(state.primary_population, 'primaryPopulation', {
      label: 'Primary population',
    }) ??
    validateField(state.problem_statement, 'problemStatement', { label: 'Problem statement' }) ??
    validateField(state.geographic_scope, 'geographicScope', { label: 'Geographic scope' })
  );
}

/**
 * Inline editor for the `nonprofit_mission` row.
 *
 * Renders below the read-only `MissionSection` when the parent opens the
 * mission section. Save fires `missionLedger.updateMission` (existing) or
 * `upsertMission` (first save). The revision row is written by the DB
 * trigger; no extra writes are needed from the client.
 */
export function MissionEditor({ mission, busy, error, onSave, onCancel }: MissionEditorProps) {
  const [form, setForm] = useState<MissionFormState>(() => toFormState(mission));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setForm(toFormState(mission));
    setLocalError(null);
  }, [mission]);

  const handleSave = async () => {
    const validationError = firstValidationError(form);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    await onSave(buildPatch(form), mission);
  };

  const disabledStyle = busy ? editorDisabledStyle : undefined;

  return (
    <div data-testid="mission-editor" style={editorContainerStyle}>
      <div>
        <label style={editorLabelStyle} htmlFor="mission-statement-input">
          Mission statement
        </label>
        <textarea
          id="mission-statement-input"
          data-testid="mission-statement-input"
          style={editorTextareaStyle}
          value={form.mission_statement}
          maxLength={FIELD_LIMITS.missionStatement}
          onChange={(e) => setForm({ ...form, mission_statement: e.target.value })}
          disabled={busy}
        />
      </div>

      <div>
        <label style={editorLabelStyle} htmlFor="vision-statement-input">
          Vision
        </label>
        <textarea
          id="vision-statement-input"
          data-testid="vision-statement-input"
          style={editorTextareaStyle}
          value={form.vision_statement}
          maxLength={FIELD_LIMITS.visionStatement}
          onChange={(e) => setForm({ ...form, vision_statement: e.target.value })}
          disabled={busy}
        />
      </div>

      <div>
        <label style={editorLabelStyle} htmlFor="theory-of-change-input">
          Theory of change
        </label>
        <textarea
          id="theory-of-change-input"
          data-testid="theory-of-change-input"
          style={editorTextareaStyle}
          value={form.theory_of_change}
          maxLength={FIELD_LIMITS.theoryOfChange}
          onChange={(e) => setForm({ ...form, theory_of_change: e.target.value })}
          disabled={busy}
        />
      </div>

      <div>
        <label style={editorLabelStyle} htmlFor="primary-population-input">
          Primary population
        </label>
        <input
          id="primary-population-input"
          data-testid="primary-population-input"
          style={editorInputStyle}
          type="text"
          value={form.primary_population}
          maxLength={FIELD_LIMITS.primaryPopulation}
          onChange={(e) => setForm({ ...form, primary_population: e.target.value })}
          disabled={busy}
        />
      </div>

      <div>
        <label style={editorLabelStyle} htmlFor="problem-statement-input">
          Problem statement
        </label>
        <textarea
          id="problem-statement-input"
          data-testid="problem-statement-input"
          style={editorTextareaStyle}
          value={form.problem_statement}
          maxLength={FIELD_LIMITS.problemStatement}
          onChange={(e) => setForm({ ...form, problem_statement: e.target.value })}
          disabled={busy}
        />
      </div>

      <div>
        <label style={editorLabelStyle} htmlFor="geographic-scope-input">
          Geographic scope
        </label>
        <input
          id="geographic-scope-input"
          data-testid="geographic-scope-input"
          style={editorInputStyle}
          type="text"
          value={form.geographic_scope}
          maxLength={FIELD_LIMITS.geographicScope}
          onChange={(e) => setForm({ ...form, geographic_scope: e.target.value })}
          disabled={busy}
        />
      </div>

      {(localError || error) && (
        <p role="alert" data-testid="mission-editor-error" style={editorErrorStyle}>
          {localError ?? error}
        </p>
      )}
      <p style={editorHintStyle}>
        Saving writes a revision row automatically. Other admins see the change on next refresh.
      </p>

      <div style={editorButtonRowStyle}>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          style={{ ...editorSecondaryButtonStyle, ...disabledStyle }}
          data-testid="mission-editor-cancel"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={busy}
          style={{ ...editorPrimaryButtonStyle, ...disabledStyle }}
          data-testid="mission-editor-save"
        >
          {busy ? 'Saving…' : 'Save mission'}
        </button>
      </div>
    </div>
  );
}
