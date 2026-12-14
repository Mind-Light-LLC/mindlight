import React, { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { GlassCard, SkeletonRow } from '@components/ui/glass';
import { useToast } from '@components/ui/Toast';
import { colors } from '@styles/tokens';
import { assistantActions, programsApi } from '@api';
import {
  PHASE1_ARTIFACT_TYPES,
  PHASE2_ARTIFACT_TYPES,
  artifactTypeLabel,
  lifecycleLabel,
  type ProgramArtifactLifecycle,
  type ProgramArtifactRecord,
  type ProgramArtifactType,
} from './programArtifactTypes';
import { useProgramArtifacts } from './useProgramArtifacts';
import { buildSeededArtifact } from './exportArtifact';
import { ProgramArtifactDetail, draftBtnStyle } from './ProgramArtifactDetail';

const ACCENT = colors.successDark;

export interface ProgramArtifactsPanelProps {
  nonprofitId: string;
  program: Record<string, unknown>;
  userId?: string | null;
  initialArtifactId?: string | null;
}

export function ProgramArtifactsPanel({
  nonprofitId,
  program,
  userId,
  initialArtifactId = null,
}: ProgramArtifactsPanelProps): JSX.Element {
  const receipt = useToast();
  const programId = String(program.id);
  const { artifacts, loading, error, createFromSpine, updateArtifact } = useProgramArtifacts(
    nonprofitId,
    programId,
  );
  const [selectedId, setSelectedId] = useState<string | null>(initialArtifactId);
  const [busy, setBusy] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (initialArtifactId) setSelectedId(initialArtifactId);
  }, [initialArtifactId]);

  useEffect(() => {
    if (!selectedId && artifacts[0]?.id) setSelectedId(artifacts[0].id);
  }, [artifacts, selectedId]);

  const selected = artifacts.find((a) => a.id === selectedId) ?? artifacts[0] ?? null;

  const draftWithPhil = async (type: ProgramArtifactType) => {
    setBusy(type);
    try {
      const seeded = buildSeededArtifact(type, program);
      await createFromSpine(type, seeded);
      receipt.success('Artifact draft created.');
    } catch {
      receipt.error('Could not create artifact draft.');
    } finally {
      setBusy(null);
    }
  };

  const transition = async (
    artifact: ProgramArtifactRecord,
    lifecycle_state: ProgramArtifactLifecycle,
  ) => {
    setBusy(artifact.id);
    try {
      if (lifecycle_state === 'published') {
        await assistantActions.execute(
          'program-artifact-publish',
          {
            artifactId: artifact.id,
            visibility: artifact.artifact_type === 'program_page' ? 'public' : 'funder',
            skipApproval: true,
          },
          nonprofitId,
          {},
          { allowUnsafePayloadKeys: true },
        );
      } else {
        await updateArtifact(artifact.id, { lifecycle_state });
      }
      receipt.success(`Artifact moved to ${lifecycleLabel(lifecycle_state).toLowerCase()}.`);
    } catch {
      receipt.error('Could not update artifact status.');
    } finally {
      setBusy(null);
    }
  };

  const saveSection = async (
    artifact: ProgramArtifactRecord,
    sectionId: string,
    bodyMarkdown: string,
  ) => {
    const sections = (artifact.content?.sections ?? []).map((s) =>
      s.id === sectionId ? { ...s, bodyMarkdown } : s,
    );
    await updateArtifact(artifact.id, { content: { ...artifact.content, sections } });
  };

  const assignSelf = async (
    artifact: ProgramArtifactRecord,
    role: 'drafter' | 'approver' | 'viewer',
  ) => {
    if (!userId) return;
    await updateArtifact(artifact.id, { assigned_to: userId, assigned_role: role });
    receipt.success(`Assigned as ${role}.`);
  };

  const addComment = async (artifact: ProgramArtifactRecord) => {
    if (!comment.trim()) return;
    await programsApi.addArtifactComment(nonprofitId, artifact.id, comment.trim(), userId);
    setComment('');
    receipt.success('Comment added.');
  };

  const quickTypes: ProgramArtifactType[] = [
    ...PHASE1_ARTIFACT_TYPES,
    ...PHASE2_ARTIFACT_TYPES,
    'custom_document',
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: '1rem' }}>
      <GlassCard accent={ACCENT} padding="1rem">
        <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
          Artifact library
        </div>
        {error ? (
          <p role="alert" style={{ color: 'var(--ml-color-danger)', fontSize: '0.82rem' }}>
            Artifacts could not be loaded.
          </p>
        ) : loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <SkeletonRow leading={false} dense aria-label="Loading artifacts" />
            <SkeletonRow leading={false} dense aria-label="Loading artifacts" />
          </div>
        ) : artifacts.length === 0 ? (
          <p style={{ color: 'var(--ml-color-text-muted, #64748b)', fontSize: '0.82rem' }}>
            No artifacts yet. Draft from the program record below.
          </p>
        ) : (
          artifacts.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelectedId(a.id)}
              style={{
                ...listBtnStyle,
                borderColor: selected?.id === a.id ? colors.successTint25 : 'rgba(0,0,0,0.08)',
                background: selected?.id === a.id ? colors.successTint08 : 'transparent',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.78rem' }}>
                {artifactTypeLabel(a.artifact_type)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ml-color-text-muted, #64748b)' }}>
                {lifecycleLabel(a.lifecycle_state)}
              </div>
              {a.stale && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--ml-color-warning)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <AlertTriangle size={12} /> Needs update
                </span>
              )}
            </button>
          ))
        )}
        <div
          style={{
            marginTop: '1rem',
            borderTop: '1px solid rgba(0,0,0,0.08)',
            paddingTop: '0.75rem',
          }}
        >
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-muted, #64748b)',
              marginBottom: '0.5rem',
            }}
          >
            Draft with Phil (seeded from program record)
          </div>
          {quickTypes.map((t) => (
            <button
              key={t}
              type="button"
              disabled={busy === t}
              onClick={() => void draftWithPhil(t)}
              style={draftBtnStyle}
            >
              <Sparkles size={12} /> {artifactTypeLabel(t)}
            </button>
          ))}
        </div>
      </GlassCard>

      <ProgramArtifactDetail
        selected={selected}
        busy={busy}
        comment={comment}
        setComment={setComment}
        onTransition={(a, st) => void transition(a, st)}
        onDraftWithPhil={(t) => void draftWithPhil(t)}
        onSaveSection={(a, sid, body) => void saveSection(a, sid, body)}
        onAssignSelf={(a, r) => void assignSelf(a, r)}
        onAddComment={(a) => void addComment(a)}
      />
    </div>
  );
}

const listBtnStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.65rem',
  marginBottom: '0.35rem',
  borderRadius: '10px',
  border: '1px solid rgba(0,0,0,0.08)',
  cursor: 'pointer',
};
