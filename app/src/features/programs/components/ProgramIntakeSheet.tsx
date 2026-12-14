import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { programsApi } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton, GlassSheet } from '@components/ui/glass';
import { useToast } from '@components/ui/Toast';
import { parseProgramCaseFromWorkspaceConfig, type ProgramCaseFieldV1 } from '@lib/programCaseV1';
import type { Beneficiary, ProgramInfo } from '../hooks/useBeneficiaries';
import type { RosterMember } from '../utils/programStaff';
import { draftIntakeFromNotes, isConfidentialProgramDefault } from './intakeNoteDraft';
import {
  ProgramIntakeCustomFields,
  ProgramIntakePlacementFields,
  ProgramPublicFormsSection,
} from './ProgramIntakeCustomFields';
import {
  intakeFieldWrapStyle,
  intakeInputStyle,
  intakeLabelStyle,
  ProgramIntakePersonSection,
  type ExistingPersonOption,
  type IntakePersonFormState,
} from './ProgramIntakePersonFields';
import { submitProgramIntake, type IntakeStatusOption } from './submitProgramIntake';

export type { IntakeStatusOption } from './submitProgramIntake';

export interface ProgramIntakeSheetProps {
  open: boolean;
  onClose: () => void;
  nonprofitId?: string;
  isDemoMode?: boolean;
  programs: ProgramInfo[];
  selectedProgramId: string;
  defaultStatus?: IntakeStatusOption;
  roster?: RosterMember[];
  onSaved: () => Promise<void> | void;
  onDemoCreated?: (_row: Beneficiary) => void;
}

export function ProgramIntakeSheet({
  open,
  onClose,
  nonprofitId = '',
  isDemoMode = false,
  programs,
  selectedProgramId,
  defaultStatus = 'active',
  roster = [],
  onSaved,
  onDemoCreated,
}: ProgramIntakeSheetProps): JSX.Element | null {
  const receipt = useToast();
  const [programId, setProgramId] = useState(selectedProgramId || programs[0]?.id || '');
  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === programId) ?? programs[0],
    [programs, programId],
  );
  const caseConfig = useMemo(() => {
    const raw = (selectedProgram?.workspace_config as Record<string, unknown> | null) ?? null;
    return parseProgramCaseFromWorkspaceConfig(raw).caseConfig;
  }, [selectedProgram]);

  const [searchTerm, setSearchTerm] = useState('');
  const [peopleMatches, setPeopleMatches] = useState<ExistingPersonOption[]>([]);
  const [selectedPerson, setSelectedPerson] = useState<ExistingPersonOption | null>(null);
  const [rawPasteNotes, setRawPasteNotes] = useState('');
  const [draftProvenance, setDraftProvenance] = useState<string[] | null>(null);

  const [personForm, setPersonForm] = useState<IntakePersonFormState>(() => ({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    city: '',
    stateCode: '',
    restricted: isConfidentialProgramDefault(selectedProgram),
  }));
  const patchPersonForm = (partial: Partial<IntakePersonFormState>) =>
    setPersonForm((prev) => ({ ...prev, ...partial }));
  const [status, setStatus] = useState<IntakeStatusOption>(defaultStatus);
  const [stage, setStage] = useState('');
  const [ownerProfileId, setOwnerProfileId] = useState('');
  const [notes, setNotes] = useState('');
  const [customValues, setCustomValues] = useState<Record<string, string | boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const firstNameRef = useRef<HTMLInputElement>(null);
  const customRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    setPersonForm((prev) => ({
      ...prev,
      restricted: isConfidentialProgramDefault(selectedProgram),
    }));
    setStage('');
  }, [selectedProgram]);

  const intakeFields: ProgramCaseFieldV1[] = caseConfig?.intakeFields ?? [];
  const firstNameInvalid = !selectedPerson && !personForm.firstName.trim();
  const missingCustomIds = intakeFields
    .filter((f) => f.required && !String(customValues[f.id] ?? '').trim())
    .map((f) => f.id);

  const handleFindPeople = async () => {
    if (!nonprofitId || !searchTerm.trim()) return;
    const res = await programsApi.listPeople(nonprofitId, { search: searchTerm.trim() });
    setPeopleMatches((res?.data as { people?: ExistingPersonOption[] } | null)?.people ?? []);
  };

  const handlePrefillNotes = () => {
    const drafted = draftIntakeFromNotes(rawPasteNotes, intakeFields);
    const p = drafted.personPatch;
    patchPersonForm({
      ...(p.first_name ? { firstName: p.first_name } : {}),
      ...(p.last_name ? { lastName: p.last_name } : {}),
      ...(p.phone ? { phone: p.phone } : {}),
      ...(p.email ? { email: p.email } : {}),
      ...(p.city ? { city: p.city } : {}),
      ...(p.state ? { stateCode: p.state } : {}),
    });
    if (Object.keys(drafted.fieldValues).length > 0) {
      setCustomValues((prev) => ({ ...prev, ...drafted.fieldValues }));
    }
    if (!notes.trim() && rawPasteNotes.trim()) setNotes(rawPasteNotes.trim());
    setDraftProvenance(
      drafted.matchedLabels.length > 0 ? drafted.matchedLabels : ['notes copied for review'],
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    if (firstNameInvalid) {
      firstNameRef.current?.focus();
      return;
    }
    if (missingCustomIds.length > 0) {
      customRefs.current[missingCustomIds[0]]?.focus();
      return;
    }
    if (!programId) return;

    setBusy(true);
    try {
      const msg = await submitProgramIntake({
        isDemoMode,
        nonprofitId,
        programId,
        selectedPerson,
        ...personForm,
        status,
        stage,
        ownerProfileId,
        notes,
        intakeFields,
        customValues,
        onDemoCreated,
      });
      receipt.success(msg);
      await onSaved();
      onClose();
    } catch {
      receipt.error('Could not save intake. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label="Program intake and enrollment"
      layer="workspaceDialog"
      data-testid="program-intake-sheet"
      style={{ width: 'min(520px, 94vw)', padding: '1.25rem 1.4rem', overflowY: 'auto' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Intake &amp; enroll</h2>
        <GlassButton
          type="button"
          size="sm"
          tone="clear"
          aria-label="Close intake"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </GlassButton>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginTop: '0.9rem' }}
      >
        <ProgramIntakePersonSection
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onFindPeople={handleFindPeople}
          peopleMatches={peopleMatches}
          selectedPerson={selectedPerson}
          setSelectedPerson={setSelectedPerson}
          rawPasteNotes={rawPasteNotes}
          setRawPasteNotes={setRawPasteNotes}
          onPrefillNotes={handlePrefillNotes}
          draftProvenance={draftProvenance}
          firstNameRef={firstNameRef}
          personForm={personForm}
          patchPersonForm={patchPersonForm}
          showFirstNameError={submitted && firstNameInvalid}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
          <div style={intakeFieldWrapStyle}>
            <label htmlFor="intake-program" style={intakeLabelStyle}>
              Program
            </label>
            <CustomSelect
              id="intake-program"
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              style={{ width: '100%' }}
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </CustomSelect>
          </div>
          <div style={intakeFieldWrapStyle}>
            <label htmlFor="intake-status" style={intakeLabelStyle}>
              Enrollment status
            </label>
            <CustomSelect
              id="intake-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as IntakeStatusOption)}
              style={{ width: '100%' }}
            >
              <option value="active">Active</option>
              <option value="waitlisted">Waitlisted</option>
              <option value="referred">Referred (sign-up to place)</option>
            </CustomSelect>
          </div>
        </div>

        <ProgramIntakePlacementFields
          stages={caseConfig?.stages ?? []}
          stage={stage}
          setStage={setStage}
          roster={roster}
          ownerProfileId={ownerProfileId}
          setOwnerProfileId={setOwnerProfileId}
        />

        <ProgramIntakeCustomFields
          fields={intakeFields}
          values={customValues}
          setValues={setCustomValues}
          submitted={submitted}
          missingIds={missingCustomIds}
          customRefs={customRefs}
        />

        <div style={intakeFieldWrapStyle}>
          <label htmlFor="intake-notes" style={intakeLabelStyle}>
            Intake notes
          </label>
          <textarea
            id="intake-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={intakeInputStyle}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <GlassButton type="button" size="sm" tone="clear" onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton type="submit" size="sm" tone="gold" disabled={busy}>
            Save intake
          </GlassButton>
        </div>
      </form>
      <ProgramPublicFormsSection program={selectedProgram} isDemoMode={isDemoMode} />
    </GlassSheet>
  );
}
