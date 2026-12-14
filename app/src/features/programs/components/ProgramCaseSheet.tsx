import React, { useMemo, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { api, programsApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { orgLocalDate } from '@lib/orgLocalDate';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton, GlassSheet } from '@components/ui/glass';
import { useToast } from '@components/ui/Toast';
import { parseProgramCaseFromWorkspaceConfig } from '@lib/programCaseV1';
import type { Beneficiary, ProgramInfo } from '../hooks/useBeneficiaries';
import { rosterMemberName, type RosterMember } from '../utils/programStaff';
import {
  caseColStyle,
  caseInputStyle,
  caseLabelStyle,
  caseSectionStyle,
  ProgramCaseActions,
} from './ProgramCaseActions';
import { PhotoObservationCaptureSheet } from './PhotoObservationCaptureSheet';

export interface ProgramCaseSheetProps {
  beneficiary: Beneficiary | null;
  onClose: () => void;
  nonprofitId?: string;
  programId: string;
  programs: ProgramInfo[];
  roster?: RosterMember[];
  onUpdated: () => Promise<void> | void;
}

export function ProgramCaseSheet({
  beneficiary,
  onClose,
  nonprofitId = '',
  programId,
  programs,
  roster = [],
  onUpdated,
}: ProgramCaseSheetProps): JSX.Element | null {
  const receipt = useToast();
  const workspace = useWorkspace() as { photoObservationCaptureEnabled?: boolean };
  const photoCaptureEnabled = workspace.photoObservationCaptureEnabled === true;
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const program = useMemo(
    () => programs.find((p) => p.id === programId) ?? programs[0],
    [programs, programId],
  );
  const caseConfig = useMemo(() => {
    const raw = (program?.workspace_config as Record<string, unknown> | null) ?? null;
    return parseProgramCaseFromWorkspaceConfig(raw).caseConfig;
  }, [program]);
  const otherPrograms = useMemo(
    () => programs.filter((p) => p.id !== programId),
    [programs, programId],
  );

  const [status, setStatus] = useState<string>(beneficiary?.status ?? 'active');
  const [stage, setStage] = useState<string>(
    typeof beneficiary?.stage === 'string' ? beneficiary.stage : '',
  );
  const [ownerProfileId, setOwnerProfileId] = useState<string>(
    typeof beneficiary?.owner_profile_id === 'string' ? beneficiary.owner_profile_id : '',
  );
  const [restricted, setRestricted] = useState<boolean>(beneficiary?.restricted === true);
  const [notes, setNotes] = useState<string>(beneficiary?.notes ?? '');

  const services = caseConfig?.services ?? [];
  const [serviceId, setServiceId] = useState<string>(services[0]?.id ?? '');
  const [quantity, setQuantity] = useState<string>('1');
  const [occurredAt, setOccurredAt] = useState<string>(() => orgLocalDate());

  const [referralProgramId, setReferralProgramId] = useState<string>(otherPrograms[0]?.id ?? '');
  const [referralNote, setReferralNote] = useState<string>('');
  const [busy, setBusy] = useState(false);

  if (!beneficiary) return null;

  const fullName =
    [beneficiary.first_name, beneficiary.last_name].filter(Boolean).join(' ') || 'Case';
  const enrollmentId = String(beneficiary.enrollment_id || beneficiary.id);

  const handleSaveCase = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!nonprofitId) return;
    setBusy(true);
    try {
      const res = await api.invoke('nonprofit-api', {
        action: 'manage-programs',
        programAction: 'update_beneficiary',
        nonprofitId,
        data: {
          id: beneficiary.id,
          status,
          stage: stage || null,
          owner_profile_id: ownerProfileId || null,
          notes,
          restricted,
        },
      });
      if (res?.error) throw new Error('Update failed');
      receipt.success('Case updated.');
      await onUpdated();
    } catch {
      receipt.error('Could not save case updates.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogService = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!nonprofitId || !serviceId.trim()) return;
    setBusy(true);
    try {
      const res = await programsApi.recordService(nonprofitId, {
        enrollmentId,
        serviceId: serviceId.trim(),
        quantity: Number(quantity) || 1,
        occurredAt: occurredAt || undefined,
      });
      if (res?.error) throw new Error('Service log failed');
      receipt.success('Service recorded.');
      await onUpdated();
    } catch {
      receipt.error('Could not log service.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!nonprofitId || !beneficiary.person_id || !referralProgramId) return;
    setBusy(true);
    try {
      const res = await programsApi.enrollPerson(nonprofitId, {
        personId: beneficiary.person_id,
        programId: referralProgramId,
        status: 'referred',
        referredFromEnrollmentId: enrollmentId,
        notes: referralNote.trim() || null,
      });
      if (res?.error) throw new Error('Referral failed');
      receipt.success('Referral sent to target program.');
      setReferralNote('');
      await onUpdated();
    } catch {
      receipt.error('Could not send referral.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassSheet
      open={Boolean(beneficiary)}
      onClose={onClose}
      aria-label={`Case record for ${fullName}`}
      layer="workspaceDialog"
      data-testid="program-case-sheet"
      style={{ width: 'min(500px, 94vw)', padding: '1.25rem 1.4rem', overflowY: 'auto' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{fullName}</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', opacity: 0.75 }}>
            {[beneficiary.phone, beneficiary.email].filter(Boolean).join(' · ') ||
              'No contact info'}
          </p>
        </div>
        <GlassButton type="button" size="sm" tone="clear" aria-label="Close case" onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </GlassButton>
      </div>

      <form onSubmit={handleSaveCase} style={caseSectionStyle}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
          <div style={caseColStyle}>
            <label htmlFor="case-status" style={caseLabelStyle}>
              Enrollment status
            </label>
            <CustomSelect
              id="case-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="active">Active</option>
              <option value="waitlisted">Waitlisted</option>
              <option value="referred">Referred</option>
              <option value="paused">Paused</option>
              <option value="graduated">Graduated</option>
              <option value="inactive">Exited</option>
            </CustomSelect>
          </div>
          <div style={caseColStyle}>
            <label htmlFor="case-stage" style={caseLabelStyle}>
              Case stage
            </label>
            {caseConfig?.stages.length ? (
              <CustomSelect
                id="case-stage"
                value={stage}
                placeholder="Unstaged"
                onChange={(e) => setStage(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="">Unstaged</option>
                {caseConfig.stages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </CustomSelect>
            ) : (
              <input
                id="case-stage"
                type="text"
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                style={caseInputStyle}
              />
            )}
          </div>
        </div>

        {roster.length > 0 ? (
          <div style={caseColStyle}>
            <label htmlFor="case-owner" style={caseLabelStyle}>
              Assigned caseworker
            </label>
            <CustomSelect
              id="case-owner"
              value={ownerProfileId}
              placeholder="Unassigned"
              onChange={(e) => setOwnerProfileId(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="">Unassigned</option>
              {roster.map((m) => (
                <option key={m.id} value={m.profile_id ?? m.id}>
                  {rosterMemberName(m)}
                </option>
              ))}
            </CustomSelect>
          </div>
        ) : null}

        <label
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}
        >
          <Checkbox checked={restricted} onChange={(e) => setRestricted(e.target.checked)} />
          Confidential record (restricted visibility)
        </label>

        <div style={caseColStyle}>
          <label htmlFor="case-notes" style={caseLabelStyle}>
            Case notes
          </label>
          <textarea
            id="case-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={caseInputStyle}
          />
        </div>

        <div>
          <GlassButton type="submit" size="sm" tone="gold" disabled={busy}>
            Save case updates
          </GlassButton>
        </div>
      </form>

      <ProgramCaseActions
        services={services}
        serviceId={serviceId}
        setServiceId={setServiceId}
        quantity={quantity}
        setQuantity={setQuantity}
        occurredAt={occurredAt}
        setOccurredAt={setOccurredAt}
        onLogService={handleLogService}
        canRefer={Boolean(beneficiary.person_id)}
        otherPrograms={otherPrograms}
        referralProgramId={referralProgramId}
        setReferralProgramId={setReferralProgramId}
        referralNote={referralNote}
        setReferralNote={setReferralNote}
        onRefer={handleRefer}
        busy={busy}
      />

      {photoCaptureEnabled && beneficiary.person_id ? (
        <div style={caseSectionStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.84rem' }}>Photo observation</strong>
            <GlassButton
              type="button"
              size="sm"
              tone="clear"
              data-testid="case-capture-photo-btn"
              onClick={() => setPhotoSheetOpen(true)}
            >
              <Camera size={14} aria-hidden="true" />
              Capture photo observation
            </GlassButton>
          </div>
          <PhotoObservationCaptureSheet
            open={photoSheetOpen}
            onClose={() => setPhotoSheetOpen(false)}
            nonprofitId={nonprofitId}
            programs={programs}
            defaultProgramId={programId}
            personId={beneficiary.person_id}
            enrollmentId={enrollmentId}
            personLabel={fullName}
            onStaged={() => void onUpdated()}
          />
        </div>
      ) : null}
    </GlassSheet>
  );
}
