import React, { useMemo, useState } from 'react';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import type { ProgramCaseFieldV1, ProgramCaseStageV1 } from '@lib/programCaseV1';
import type { ProgramInfo } from '../hooks/useBeneficiaries';
import FormsTab from '../programs-view/FormsTab';
import { rosterMemberName, type RosterMember } from '../utils/programStaff';
import {
  intakeErrorStyle,
  intakeFieldWrapStyle,
  intakeInputStyle,
  intakeLabelStyle,
} from './ProgramIntakePersonFields';

export function ProgramIntakePlacementFields({
  stages,
  stage,
  setStage,
  roster,
  ownerProfileId,
  setOwnerProfileId,
}: {
  stages: ProgramCaseStageV1[];
  stage: string;
  setStage: (_v: string) => void;
  roster: RosterMember[];
  ownerProfileId: string;
  setOwnerProfileId: (_v: string) => void;
}): JSX.Element {
  return (
    <>
      {stages.length > 0 ? (
        <div style={intakeFieldWrapStyle}>
          <label htmlFor="intake-stage" style={intakeLabelStyle}>
            Stage
          </label>
          <CustomSelect
            id="intake-stage"
            value={stage}
            placeholder="Select stage"
            onChange={(e) => setStage(e.target.value)}
            style={{ width: '100%' }}
          >
            <option value="">Select stage</option>
            {stages.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </CustomSelect>
        </div>
      ) : null}
      {roster.length > 0 ? (
        <div style={intakeFieldWrapStyle}>
          <label htmlFor="intake-caseworker" style={intakeLabelStyle}>
            Assigned caseworker
          </label>
          <CustomSelect
            id="intake-caseworker"
            value={ownerProfileId}
            placeholder="Creator (default)"
            onChange={(e) => setOwnerProfileId(e.target.value)}
            style={{ width: '100%' }}
          >
            <option value="">Creator (default)</option>
            {roster.map((m) => (
              <option key={m.id} value={m.profile_id ?? m.id}>
                {rosterMemberName(m)}
              </option>
            ))}
          </CustomSelect>
        </div>
      ) : null}
    </>
  );
}

export function ProgramIntakeCustomFields({
  fields,
  values,
  setValues,
  submitted,
  missingIds,
  customRefs,
}: {
  fields: ProgramCaseFieldV1[];
  values: Record<string, string | boolean>;
  setValues: React.Dispatch<React.SetStateAction<Record<string, string | boolean>>>;
  submitted: boolean;
  missingIds: string[];
  customRefs: React.MutableRefObject<Record<string, HTMLElement | null>>;
}): JSX.Element {
  return (
    <>
      {fields.map((field) => {
        const invalid = submitted && missingIds.includes(field.id);
        const errId = `intake-custom-err-${field.id}`;
        const ctrlId = `intake-custom-${field.id}`;
        if (field.kind === 'boolean') {
          return (
            <label
              key={field.id}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}
            >
              <Checkbox
                checked={Boolean(values[field.id])}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.id]: e.target.checked }))}
              />
              {field.label}
            </label>
          );
        }
        return (
          <div key={field.id} style={intakeFieldWrapStyle}>
            <label htmlFor={ctrlId} style={intakeLabelStyle}>
              {field.label}
              {field.required ? ' *' : ''}
            </label>
            {field.kind === 'select' ? (
              <div
                ref={(el) => {
                  customRefs.current[field.id] = el?.querySelector('button') ?? el;
                }}
              >
                <CustomSelect
                  id={ctrlId}
                  required={field.required}
                  value={String(values[field.id] ?? '')}
                  placeholder={`Select ${field.label}`}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.id]: e.target.value }))}
                  style={{ width: '100%' }}
                >
                  <option value="">Select {field.label}</option>
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </CustomSelect>
              </div>
            ) : field.kind === 'date' ? (
              <div
                ref={(el) => {
                  customRefs.current[field.id] = el?.querySelector('button') ?? el;
                }}
              >
                <DatePicker
                  id={ctrlId}
                  aria-label={field.label}
                  value={String(values[field.id] ?? '')}
                  onChange={(next) => setValues((prev) => ({ ...prev, [field.id]: next }))}
                />
              </div>
            ) : (
              <input
                ref={(el) => {
                  customRefs.current[field.id] = el;
                }}
                id={ctrlId}
                type={field.kind === 'number' ? 'number' : 'text'}
                value={String(values[field.id] ?? '')}
                aria-invalid={invalid ? 'true' : 'false'}
                aria-describedby={invalid ? errId : undefined}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.id]: e.target.value }))}
                style={intakeInputStyle}
              />
            )}
            {invalid ? (
              <span id={errId} role="alert" style={intakeErrorStyle}>
                {field.label} is required.
              </span>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export function ProgramPublicFormsSection({
  program,
  isDemoMode = false,
}: {
  program?: Pick<ProgramInfo, 'id' | 'name'> | null;
  isDemoMode?: boolean;
}): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const programs = useMemo(
    () => (program?.id ? [{ id: program.id, name: program.name }] : []),
    [program?.id, program?.name],
  );
  if (isDemoMode || !program?.id) return null;
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      style={{
        marginTop: '0.85rem',
        paddingTop: '0.75rem',
        borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
      }}
    >
      <summary
        style={{
          cursor: 'pointer',
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-muted, #64748b)',
        }}
      >
        Public intake form link
      </summary>
      {open ? (
        <div style={{ marginTop: '0.65rem' }}>
          <FormsTab programs={programs} isFree={false} />
        </div>
      ) : null}
    </details>
  );
}
