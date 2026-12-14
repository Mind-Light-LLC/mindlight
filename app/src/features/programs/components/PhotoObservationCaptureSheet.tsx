import React, { useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { fieldProposalReviewApi, storageApi, type StagePhotoExtraction } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton, GlassSheet } from '@components/ui/glass';
import { useToast } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import type { ProgramInfo } from '../hooks/useBeneficiaries';
import {
  caseColStyle,
  caseInputStyle,
  caseLabelStyle,
  caseSectionStyle,
} from './ProgramCaseActions';

export interface PhotoObservationCaptureSheetProps {
  open: boolean;
  onClose: () => void;
  nonprofitId: string;
  programs: ProgramInfo[];
  defaultProgramId: string;
  personId?: string | null;
  enrollmentId?: string | null;
  personLabel?: string | null;
  onStaged?: () => void;
}

type CaptureModeChoice =
  'auto' | 'program_metric' | 'inventory_movement' | 'individual_observation';

const pillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '3px 9px',
  borderRadius: '9999px',
  fontSize: '0.75rem',
  fontWeight: 600,
  background: 'rgba(146, 112, 44, 0.12)',
  color: 'var(--ml-color-text-primary, #1c1913)',
};

export function PhotoObservationCaptureSheet({
  open,
  onClose,
  nonprofitId,
  programs,
  defaultProgramId,
  personId = null,
  enrollmentId = null,
  personLabel = null,
  onStaged,
}: PhotoObservationCaptureSheetProps): JSX.Element | null {
  const { user } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [programId, setProgramId] = useState<string>(defaultProgramId || programs[0]?.id || '');
  const [modeChoice, setModeChoice] = useState<CaptureModeChoice>(
    personId ? 'individual_observation' : 'auto',
  );
  const [caption, setCaption] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    proposalId: string;
    extraction: StagePhotoExtraction;
  } | null>(null);

  if (!open) return null;

  const title = personLabel
    ? `Capture photo observation for ${personLabel}`
    : 'Capture photo count or observation';

  const handleAnalyzeAndStage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) {
      setError('Choose or snap a photo first.');
      return;
    }
    if (!nonprofitId || !user?.id) {
      setError('Sign in to an active workspace before uploading a photo.');
      return;
    }

    setBusy(true);
    setError(null);
    setReceipt(null);

    const uploaded = await storageApi.uploadPhilAttachment(file, nonprofitId, user.id);
    if ('message' in uploaded) {
      setBusy(false);
      setError(uploaded.message);
      toast.error('Could not upload that photo.');
      return;
    }

    const { data, error: stageErr } = await fieldProposalReviewApi.stagePhoto({
      nonprofitId,
      storagePath: uploaded.ref.storagePath,
      mediaType: uploaded.ref.mediaType,
      programId: programId || null,
      personId: personId || null,
      enrollmentId: enrollmentId || null,
      ...(caption.trim() ? { caption: caption.trim() } : {}),
      ...(modeChoice !== 'auto' ? { modeHint: modeChoice } : {}),
    });
    setBusy(false);

    if (stageErr || !data) {
      const msg = stageErr?.message || 'Phil could not count or stage that photo.';
      setError(msg);
      toast.error(msg);
      return;
    }

    const payload = data as { proposalId?: string; extraction?: StagePhotoExtraction };
    if (!payload.proposalId || !payload.extraction) {
      setError('Unexpected response while staging photo.');
      toast.error('Photo could not be queued for review.');
      return;
    }

    setReceipt({ proposalId: payload.proposalId, extraction: payload.extraction });
    toast.success('Photo counted and queued in Field Reports for confirmation.');
    onStaged?.();
  };

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label={title}
      layer="workspaceDialog"
      data-testid="photo-observation-capture-sheet"
      style={{ width: 'min(500px, 94vw)', padding: '1.25rem 1.4rem', overflowY: 'auto' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{title}</h2>
          <p
            style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--ml-color-text-muted)' }}
          >
            Phil counts items and extracts metrics from your photo, then holds it for confirmation.
          </p>
        </div>
        <GlassButton
          type="button"
          size="sm"
          tone="clear"
          aria-label="Close photo capture"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </GlassButton>
      </div>

      <form onSubmit={handleAnalyzeAndStage} style={caseSectionStyle}>
        {programs.length > 0 && !personId ? (
          <div style={caseColStyle}>
            <label htmlFor="photo-cap-program" style={caseLabelStyle}>
              Program
            </label>
            <CustomSelect
              id="photo-cap-program"
              aria-label="Program"
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </CustomSelect>
          </div>
        ) : null}

        {!personId ? (
          <div style={caseColStyle}>
            <label htmlFor="photo-cap-mode" style={caseLabelStyle}>
              What are you capturing?
            </label>
            <CustomSelect
              id="photo-cap-mode"
              aria-label="What are you capturing?"
              value={modeChoice}
              onChange={(e) => setModeChoice(e.target.value as CaptureModeChoice)}
            >
              <option value="auto">Let Phil detect automatically</option>
              <option value="program_metric">Program metric or activity count</option>
              <option value="inventory_movement">Shipment or inventory count</option>
              <option value="individual_observation">Individual participant observation</option>
            </CustomSelect>
          </div>
        ) : null}

        <div style={caseColStyle}>
          <label htmlFor="photo-cap-file" style={caseLabelStyle}>
            Photo
          </label>
          <input
            ref={fileRef}
            id="photo-cap-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            capture="environment"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setReceipt(null);
            }}
            style={caseInputStyle}
          />
        </div>

        <div style={caseColStyle}>
          <label htmlFor="photo-cap-caption" style={caseLabelStyle}>
            Context note (optional)
          </label>
          <input
            id="photo-cap-caption"
            type="text"
            placeholder={
              personId
                ? 'e.g. Count pantry vouchers or record reading fluency score'
                : 'e.g. Count produce crates delivered for Friday Pantry'
            }
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            style={caseInputStyle}
          />
        </div>

        {error ? (
          <div
            role="alert"
            style={{ fontSize: '0.8rem', color: 'var(--ml-color-danger, #b91c1c)' }}
          >
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <GlassButton type="submit" size="sm" tone="gold" disabled={busy || !file}>
            <Camera size={14} aria-hidden="true" />
            {busy ? 'Counting from photo...' : 'Count and stage for review'}
          </GlassButton>
        </div>
      </form>

      {receipt ? (
        <section
          aria-label="Staged photo count receipt"
          data-testid="photo-staged-receipt"
          style={caseSectionStyle}
        >
          <strong style={{ fontSize: '0.86rem' }}>
            {receipt.extraction.totalCount !== null
              ? `Counted ${receipt.extraction.totalCount.toLocaleString('en-US')}${receipt.extraction.unit ? ` ${receipt.extraction.unit}` : ''} (${receipt.extraction.observedWhat})`
              : receipt.extraction.summary}
          </strong>
          {receipt.extraction.countedItems.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {receipt.extraction.countedItems.map((item, idx) => (
                <span key={`${item.label}-${idx}`} style={pillStyle}>
                  {item.count.toLocaleString('en-US')} {item.unit} · {item.label}
                </span>
              ))}
            </div>
          ) : null}
          {Object.keys(receipt.extraction.extractedFields).length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {Object.entries(receipt.extraction.extractedFields).map(([k, v]) => (
                <span key={k} style={pillStyle}>
                  {k}: {String(v)}
                </span>
              ))}
            </div>
          ) : null}
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ml-color-text-muted)' }}>
            Queued in Field Reports (Team &gt; Approvals). Nothing enters the canonical record until
            a reviewer names the metric and confirms.
          </p>
        </section>
      ) : null}
    </GlassSheet>
  );
}
