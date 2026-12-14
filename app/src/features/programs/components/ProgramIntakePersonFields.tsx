import React from 'react';
import Checkbox from '@components/ui/Checkbox';
import { GlassButton } from '@components/ui/glass';

export interface ExistingPersonOption {
  id: string;
  display_name: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  restricted?: boolean;
  enrollments?: Array<{ id: string; program_id: string; program_name?: string | null }>;
}

export const intakeFieldWrapStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};
export const intakeLabelStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary, #1c1913)',
};
export const intakeInputStyle: React.CSSProperties = {
  padding: '0.5rem 0.65rem',
  borderRadius: '10px',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.16))',
  background: 'var(--ml-color-surface-card, #fdfcf8)',
  color: 'var(--ml-color-text-primary, #1c1913)',
  fontSize: '0.85rem',
};
export const intakeErrorStyle: React.CSSProperties = {
  fontSize: '0.75rem',
  color: 'var(--ml-color-danger, #c0392b)',
};

export interface IntakePersonFormState {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  city: string;
  stateCode: string;
  restricted: boolean;
}

export interface ProgramIntakePersonSectionProps {
  searchTerm: string;
  setSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  onFindPeople: () => void;
  peopleMatches: ExistingPersonOption[];
  selectedPerson: ExistingPersonOption | null;
  setSelectedPerson: React.Dispatch<React.SetStateAction<ExistingPersonOption | null>>;
  rawPasteNotes: string;
  setRawPasteNotes: React.Dispatch<React.SetStateAction<string>>;
  onPrefillNotes: () => void;
  draftProvenance: string[] | null;
  firstNameRef: React.RefObject<HTMLInputElement | null>;
  personForm: IntakePersonFormState;
  patchPersonForm: (_partial: Partial<IntakePersonFormState>) => void;
  showFirstNameError: boolean;
}

export function ProgramIntakePersonSection(props: ProgramIntakePersonSectionProps): JSX.Element {
  const {
    searchTerm,
    setSearchTerm,
    onFindPeople,
    peopleMatches,
    selectedPerson,
    setSelectedPerson,
    rawPasteNotes,
    setRawPasteNotes,
    onPrefillNotes,
    draftProvenance,
    firstNameRef,
    personForm,
    patchPersonForm,
    showFirstNameError,
  } = props;

  const textCells: Array<{
    id: string;
    label: string;
    type: string;
    key: keyof Omit<IntakePersonFormState, 'firstName' | 'restricted'>;
    max?: number;
  }> = [
    { id: 'intake-last-name', label: 'Last name', type: 'text', key: 'lastName' },
    { id: 'intake-phone', label: 'Phone', type: 'tel', key: 'phone' },
    { id: 'intake-email', label: 'Email', type: 'email', key: 'email' },
    { id: 'intake-city', label: 'City', type: 'text', key: 'city' },
    { id: 'intake-state', label: 'State', type: 'text', key: 'stateCode', max: 2 },
  ];

  return (
    <>
      <div style={intakeFieldWrapStyle}>
        <label htmlFor="intake-person-search" style={intakeLabelStyle}>
          Search existing people across programs
        </label>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <input
            id="intake-person-search"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Name or email"
            style={{ ...intakeInputStyle, flex: 1 }}
          />
          <GlassButton type="button" size="sm" tone="clear" onClick={onFindPeople}>
            Find person
          </GlassButton>
        </div>
        {peopleMatches.length > 0 && !selectedPerson ? (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '4px' }}
          >
            {peopleMatches.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Select ${p.display_name}`}
                onClick={() => setSelectedPerson(p)}
                style={{ ...intakeInputStyle, textAlign: 'left', cursor: 'pointer' }}
              >
                <strong>{p.display_name}</strong>
                {p.enrollments?.length
                  ? ` (${p.enrollments.map((enr) => enr.program_name || 'Enrolled').join(', ')})`
                  : ''}
              </button>
            ))}
          </div>
        ) : null}
        {selectedPerson ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              Enrolling existing record: {selectedPerson.display_name}
            </span>
            <GlassButton
              type="button"
              size="sm"
              tone="clear"
              onClick={() => setSelectedPerson(null)}
            >
              Enter new person
            </GlassButton>
          </div>
        ) : null}
      </div>

      {!selectedPerson ? (
        <>
          <div style={intakeFieldWrapStyle}>
            <label htmlFor="intake-paste-notes" style={intakeLabelStyle}>
              Paste call or walk-in notes (optional)
            </label>
            <textarea
              id="intake-paste-notes"
              rows={2}
              value={rawPasteNotes}
              onChange={(e) => setRawPasteNotes(e.target.value)}
              style={intakeInputStyle}
            />
            <div>
              <GlassButton type="button" size="sm" tone="clear" onClick={onPrefillNotes}>
                Prefill draft fields
              </GlassButton>
            </div>
            {draftProvenance ? (
              <p role="status" style={{ margin: 0, fontSize: '0.76rem', fontWeight: 600 }}>
                Drafted from pasted notes ({draftProvenance.join(', ')}). Review and edit before
                saving; nothing is saved automatically.
              </p>
            ) : null}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div style={intakeFieldWrapStyle}>
              <label htmlFor="intake-first-name" style={intakeLabelStyle}>
                First name *
              </label>
              <input
                ref={firstNameRef}
                id="intake-first-name"
                type="text"
                value={personForm.firstName}
                aria-invalid={showFirstNameError ? 'true' : 'false'}
                aria-describedby={showFirstNameError ? 'intake-first-name-error' : undefined}
                onChange={(e) => patchPersonForm({ firstName: e.target.value })}
                style={intakeInputStyle}
              />
              {showFirstNameError ? (
                <span id="intake-first-name-error" role="alert" style={intakeErrorStyle}>
                  First name is required to record an intake.
                </span>
              ) : null}
            </div>
            {textCells.map((cell) => (
              <div key={cell.id} style={intakeFieldWrapStyle}>
                <label htmlFor={cell.id} style={intakeLabelStyle}>
                  {cell.label}
                </label>
                <input
                  id={cell.id}
                  type={cell.type}
                  maxLength={cell.max}
                  value={personForm[cell.key]}
                  onChange={(e) => patchPersonForm({ [cell.key]: e.target.value })}
                  style={intakeInputStyle}
                />
              </div>
            ))}
          </div>

          <label
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}
          >
            <Checkbox
              checked={personForm.restricted}
              onChange={(e) => patchPersonForm({ restricted: e.target.checked })}
            />
            Confidential record: only leadership and the assigned caseworker can see this person
          </label>
        </>
      ) : null}
    </>
  );
}
