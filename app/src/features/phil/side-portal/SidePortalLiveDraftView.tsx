/**
 * Live Phil drafting stage inside the Workspace Side Portal: streams tokens,
 * supports direct editing, enforces FNV-1a citation seals, tracks lifecycle and
 * checkpoints, pins live cards, and connects governed delivery. No em dashes.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { OrgArtifactVersionReason } from '@api';
import { SidePortalArtifactGovernanceBar } from './SidePortalArtifactGovernanceBar';
import { SidePortalLiveDraftDeliveryBar } from './SidePortalLiveDraftDeliveryBar';
import {
  SidePortalLiveDraftEditorFields,
  SidePortalLiveDraftStreamControls,
  liveDraftEyebrowStyle,
  liveDraftTitleStyle,
} from './SidePortalLiveDraftEditorFields';
import { SidePortalReportStage } from './SidePortalReportStage';
import { computeCitationSeal, hashCitedText } from './sidePortalArtifactDoc';
import {
  extractStyleFromUploadedReport,
  loadOrgDocStyle,
  readFileAsDataUrl,
  saveOrgDocStyle,
  type SidePortalDocImage,
  type SidePortalDocStyle,
} from './sidePortalDocStyle';
import type { SidePortalArtifactLifecycle, SidePortalLiveDraftPayload } from './sidePortalTypes';
import { useSidePortalLiveStream } from './useSidePortalLiveStream';
import { resolveOrgArtifactsApi } from './useSidePortalOrgArtifacts';

export interface SidePortalLiveDraftViewProps {
  draft: SidePortalLiveDraftPayload | null;
  nonprofitId: string;
  orgName?: string | null;
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  docStyle?: SidePortalDocStyle;
  onDocStyleChange?: (next: SidePortalDocStyle) => void;
  externalImages?: readonly SidePortalDocImage[];
  onRemoveExternalImage?: (id: string) => void;
  onUpdateDraft: (id: string, patch: Partial<SidePortalLiveDraftPayload>) => void;
  onAdvanceLifecycle?: (
    draftId: string,
    nextState: SidePortalArtifactLifecycle,
  ) => Promise<boolean> | void;
  onSaveCheckpoint?: (draftId: string, reason?: OrgArtifactVersionReason) => Promise<number> | void;
}

function resolveStartingBody(draft: SidePortalLiveDraftPayload | null): string {
  if (!draft) return '';
  return draft.initialBody?.trim() ? draft.initialBody : draft.autoStream ? '' : draft.fallbackBody;
}

function resolveInitialSeal(
  draft: SidePortalLiveDraftPayload | null,
  startBody: string,
): string | undefined {
  if (!draft) return undefined;
  if (draft.sealedBodyHash) return draft.sealedBodyHash;
  return draft.citations.length > 0 && startBody.trim() ? hashCitedText(startBody) : undefined;
}

export function SidePortalLiveDraftView({
  draft,
  nonprofitId,
  orgName,
  user,
  docStyle: controlledStyle,
  onDocStyleChange,
  externalImages = [],
  onRemoveExternalImage,
  onUpdateDraft,
  onAdvanceLifecycle,
  onSaveCheckpoint,
}: SidePortalLiveDraftViewProps) {
  const [localStyle, setLocalStyle] = useState<SidePortalDocStyle>(() =>
    loadOrgDocStyle(nonprofitId),
  );
  const activeStyle = controlledStyle ?? localStyle;
  const updateStyle = useCallback(
    (next: SidePortalDocStyle) => {
      setLocalStyle(next);
      saveOrgDocStyle(nonprofitId, next);
      onDocStyleChange?.(next);
    },
    [nonprofitId, onDocStyleChange],
  );

  const [localImages, setLocalImages] = useState<SidePortalDocImage[]>([]);
  const allImages = [...externalImages, ...localImages];
  const [mode, setMode] = useState<SidePortalLiveDraftPayload['kind']>(
    draft?.kind ?? 'stewardship_note',
  );
  const [to, setTo] = useState(draft?.donorEmail ?? '');
  const [subject, setSubject] = useState(draft?.subject ?? '');
  const [body, setBody] = useState(() => resolveStartingBody(draft));
  const [citations, setCitations] = useState<string[]>(draft?.citations ?? []);
  const [sealedHash, setSealedHash] = useState<string | undefined>(() =>
    resolveInitialSeal(draft, resolveStartingBody(draft)),
  );
  const [versionNum, setVersionNum] = useState<number>(
    draft?.version && draft.version >= 1 ? draft.version : 1,
  );
  const [lifecycle, setLifecycle] = useState<SidePortalArtifactLifecycle>(
    draft?.lifecycleState ?? 'draft',
  );
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const userEditedBodyRef = useRef(false);
  const activeDraftIdRef = useRef<string | null>(draft?.id ?? null);
  const lastPropBodyRef = useRef<string | undefined>(draft?.initialBody);

  useEffect(() => {
    if (!draft) return;
    if (activeDraftIdRef.current !== draft.id) {
      const startBody = resolveStartingBody(draft);
      activeDraftIdRef.current = draft.id;
      lastPropBodyRef.current = draft.initialBody;
      userEditedBodyRef.current = false;
      setMode(draft.kind);
      setTo(draft.donorEmail ?? '');
      setSubject(draft.subject);
      setBody(startBody);
      setCitations(draft.citations);
      setSealedHash(resolveInitialSeal(draft, startBody));
      setVersionNum(draft.version && draft.version >= 1 ? draft.version : 1);
      setLifecycle(draft.lifecycleState ?? 'draft');
      setCopiedBrief(false);
      setCopyError(null);
      return;
    }
    if (draft.version && draft.version >= 1 && draft.version !== versionNum) {
      setVersionNum(draft.version);
    }
    if (draft.lifecycleState && draft.lifecycleState !== lifecycle) {
      setLifecycle(draft.lifecycleState);
    }
  }, [draft, lifecycle, versionNum]);

  const handleStreamComplete = useCallback(
    (finalBody: string, mergedCitations: string[]) => {
      const nextHash = mergedCitations.length > 0 ? hashCitedText(finalBody) : undefined;
      setBody(finalBody);
      setCitations(mergedCitations);
      setSealedHash(nextHash);
      if (draft) {
        onUpdateDraft(draft.id, {
          initialBody: finalBody,
          citations: mergedCitations,
          ...(nextHash ? { sealedBodyHash: nextHash } : {}),
        });
      }
    },
    [draft, onUpdateDraft],
  );

  const { isStreaming, stepLabel, statusNote, redraftWithPhil, editWithPhil } =
    useSidePortalLiveStream({
      nonprofitId,
      draft,
      onDelta: setBody,
      onComplete: handleStreamComplete,
    });

  useEffect(() => {
    if (!draft || activeDraftIdRef.current !== draft.id) return;
    if (draft.initialBody === lastPropBodyRef.current) return;
    lastPropBodyRef.current = draft.initialBody;
    if (!userEditedBodyRef.current && !isStreaming && draft.initialBody?.trim()) {
      setBody(draft.initialBody);
      setSealedHash((prev) => prev ?? resolveInitialSeal(draft, draft.initialBody!));
    }
  }, [draft, draft?.initialBody, isStreaming]);

  if (!draft) {
    return (
      <div
        data-testid="side-portal-live-draft-empty"
        style={{ padding: '16px', fontSize: '12.5px', color: 'var(--ml-color-text-muted)' }}
      >
        Select a live draft from the Portal Launcher to edit or send.
      </div>
    );
  }

  const citationSeal = computeCitationSeal(body, citations, sealedHash);
  const eyebrowText = draft.eyebrowLabel
    ? draft.eyebrowLabel.includes('Live Phil Stage')
      ? draft.eyebrowLabel
      : `${draft.eyebrowLabel} · Live Phil Stage`
    : mode === 'donor_brief'
      ? 'Pre-Call Donor Brief · Live Phil Stage'
      : mode === 'segment_mailer'
        ? 'Segment Mailer · Live Phil Stage'
        : 'Donor Stewardship Note · Live Phil Stage';

  const handleTurnIntoNote = () => {
    const nextTo = (to || draft.donorEmail || '').trim();
    const nextSubject =
      subject.trim() && !subject.toLowerCase().includes('brief')
        ? subject
        : draft.donorName
          ? `Thank you, ${draft.donorName}`
          : 'Following up with gratitude';
    setMode('stewardship_note');
    setTo(nextTo);
    setSubject(nextSubject);
    onUpdateDraft(draft.id, {
      kind: 'stewardship_note',
      donorEmail: nextTo,
      subject: nextSubject,
      initialBody: body,
    });
  };

  const handleSelectLifecycle = (nextState: SidePortalArtifactLifecycle) => {
    setLifecycle(nextState);
    onUpdateDraft(draft.id, { lifecycleState: nextState });
    if (onAdvanceLifecycle) void onAdvanceLifecycle(draft.id, nextState);
    else if (draft.orgArtifactId) {
      void resolveOrgArtifactsApi()?.setLifecycle?.(draft.orgArtifactId, nextState);
    }
  };

  const handleSaveCheckpoint = () => {
    if (onSaveCheckpoint) {
      void Promise.resolve(onSaveCheckpoint(draft.id, 'checkpoint')).then((v) =>
        setVersionNum(typeof v === 'number' && v >= 1 ? v : versionNum + 1),
      );
      return;
    }
    const nextVer = versionNum + 1;
    setVersionNum(nextVer);
    onUpdateDraft(draft.id, { version: nextVer });
    if (draft.orgArtifactId) {
      void resolveOrgArtifactsApi()?.snapshot?.(draft.orgArtifactId, 'checkpoint');
    }
  };

  const safeOrgName = orgName?.trim() || 'Our Organization';

  const handleUploadImageFile = (file: File) => {
    void readFileAsDataUrl(file).then((src) => {
      setLocalImages((prev) => [
        ...prev,
        { id: `img-${Date.now()}-${prev.length}`, src, alt: file.name },
      ]);
    });
  };

  const handleUploadLogoFile = (file: File) => {
    void readFileAsDataUrl(file).then((logoDataUrl) => {
      updateStyle({ ...activeStyle, logoDataUrl });
    });
  };

  const handleMatchReportFile = (file: File) => {
    void extractStyleFromUploadedReport(file, activeStyle).then((matched) => {
      updateStyle(matched);
    });
  };

  const handleRemoveImage = (id: string) => {
    setLocalImages((prev) => prev.filter((img) => img.id !== id));
    onRemoveExternalImage?.(id);
  };

  return (
    <div
      data-testid="side-portal-live-draft-view"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      <div>
        <span style={liveDraftEyebrowStyle}>{eyebrowText}</span>
        <h3 style={liveDraftTitleStyle}>{draft.title}</h3>
      </div>

      <SidePortalArtifactGovernanceBar
        draftTitle={draft.title}
        subject={subject}
        citationSeal={citationSeal}
        versionNumber={versionNum}
        lifecycleState={lifecycle}
        isStreaming={isStreaming}
        onResealWithPhil={() => {
          userEditedBodyRef.current = false;
          redraftWithPhil();
        }}
        onSelectLifecycle={handleSelectLifecycle}
        onSaveCheckpoint={handleSaveCheckpoint}
      />

      {mode === 'donor_brief' ? (
        <SidePortalReportStage
          orgName={safeOrgName}
          title={draft.title}
          body={body}
          bodyLabel={draft.bodyLabel}
          style={activeStyle}
          images={allImages}
          citations={citations}
          isStreaming={isStreaming}
          stepLabel={stepLabel}
          statusNote={statusNote}
          copiedBrief={copiedBrief}
          copyError={copyError}
          onRedraft={() => {
            userEditedBodyRef.current = false;
            redraftWithPhil();
          }}
          onApplyPhilEdit={(instruction) => {
            userEditedBodyRef.current = false;
            editWithPhil(instruction, body);
          }}
          onChangeColor={(hex) => updateStyle({ ...activeStyle, primaryColor: hex })}
          onChangeFont={(fontFamily) => updateStyle({ ...activeStyle, fontFamily })}
          onUploadLogo={handleUploadLogoFile}
          onUploadImage={handleUploadImageFile}
          onRemoveImage={handleRemoveImage}
          onMatchReportFile={handleMatchReportFile}
          onBodyChange={(next) => {
            userEditedBodyRef.current = true;
            setBody(next);
            setCopiedBrief(false);
            onUpdateDraft(draft.id, { initialBody: next });
          }}
          onCopyBrief={() => {
            setCopyError(null);
            navigator.clipboard
              .writeText(body)
              .then(() => setCopiedBrief(true))
              .catch(() =>
                setCopyError(
                  'Clipboard access is unavailable. Select the brief text above to copy.',
                ),
              );
          }}
          onTurnIntoNote={handleTurnIntoNote}
        />
      ) : (
        <>
          <SidePortalLiveDraftStreamControls
            isStreaming={isStreaming}
            stepLabel={stepLabel}
            statusNote={statusNote}
            onRedraft={(tone) => {
              userEditedBodyRef.current = false;
              redraftWithPhil(tone);
            }}
          />

          <SidePortalLiveDraftEditorFields
            mode={mode}
            to={to}
            subject={subject}
            body={body}
            bodyLabel={draft.bodyLabel}
            isStreaming={isStreaming}
            audienceLabel={draft.audienceLabel}
            recipients={draft.recipients ?? []}
            citations={citations}
            onToChange={(next) => {
              setTo(next);
              onUpdateDraft(draft.id, { donorEmail: next });
            }}
            onSubjectChange={(next) => {
              setSubject(next);
              onUpdateDraft(draft.id, { subject: next });
            }}
            onBodyChange={(next) => {
              userEditedBodyRef.current = true;
              setBody(next);
              setCopiedBrief(false);
              onUpdateDraft(draft.id, { initialBody: next });
            }}
          />

          <SidePortalLiveDraftDeliveryBar
            nonprofitId={nonprofitId}
            draft={draft}
            effectiveKind={mode === 'segment_mailer' ? 'segment_mailer' : 'stewardship_note'}
            to={to}
            subject={subject}
            body={body}
            isStreaming={isStreaming}
            user={user}
          />
        </>
      )}
    </div>
  );
}
