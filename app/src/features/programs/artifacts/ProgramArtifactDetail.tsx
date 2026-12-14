import React from 'react';
import { CheckCircle, Download, FileText, Sparkles, type LucideIcon } from 'lucide-react';
import { GlassCard } from '@components/ui/glass';
import { colors } from '@styles/tokens';
import {
  lifecycleLabel,
  type ProgramArtifactLifecycle,
  type ProgramArtifactRecord,
  type ProgramArtifactType,
} from './programArtifactTypes';
import { downloadArtifactText } from './exportArtifact';

const ACCENT = colors.successDark;

export interface ProgramArtifactDetailProps {
  selected: ProgramArtifactRecord | null;
  busy: string | null;
  comment: string;
  setComment: (_value: string) => void;
  onTransition: (_artifact: ProgramArtifactRecord, _state: ProgramArtifactLifecycle) => void;
  onDraftWithPhil: (_type: ProgramArtifactType) => void;
  onSaveSection: (
    _artifact: ProgramArtifactRecord,
    _sectionId: string,
    _bodyMarkdown: string,
  ) => void;
  onAssignSelf: (
    _artifact: ProgramArtifactRecord,
    _role: 'drafter' | 'approver' | 'viewer',
  ) => void;
  onAddComment: (_artifact: ProgramArtifactRecord) => void;
}

export function ProgramArtifactDetail({
  selected,
  busy,
  comment,
  setComment,
  onTransition,
  onDraftWithPhil,
  onSaveSection,
  onAssignSelf,
  onAddComment,
}: ProgramArtifactDetailProps): JSX.Element {
  return (
    <GlassCard accent={ACCENT} padding="1rem">
      {!selected ? (
        <p style={{ color: 'var(--ml-color-text-muted, #64748b)' }}>
          Select or create an artifact to edit.
        </p>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.5rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontWeight: 800 }}>{selected.title}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ml-color-text-muted, #64748b)' }}>
                {lifecycleLabel(selected.lifecycle_state)}
                {selected.stale ? ' · spine changed since draft' : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {selected.lifecycle_state === 'draft' && (
                <ActionChip
                  label="Submit for review"
                  onClick={() => onTransition(selected, 'in_review')}
                  busy={busy === selected.id}
                />
              )}
              {selected.lifecycle_state === 'in_review' && (
                <ActionChip
                  label="Approve"
                  icon={CheckCircle}
                  onClick={() => onTransition(selected, 'approved')}
                  busy={busy === selected.id}
                />
              )}
              {selected.lifecycle_state === 'approved' && (
                <ActionChip
                  label="Publish"
                  onClick={() => onTransition(selected, 'published')}
                  busy={busy === selected.id}
                />
              )}
              <ActionChip
                label="Export"
                icon={Download}
                onClick={() => downloadArtifactText(selected.title, selected.content)}
              />
              {selected.stale && (
                <ActionChip
                  label="Regenerate"
                  icon={Sparkles}
                  onClick={() => onDraftWithPhil(selected.artifact_type)}
                />
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.35rem', margin: '0.75rem 0' }}>
            <ActionChip label="I'm drafter" onClick={() => onAssignSelf(selected, 'drafter')} />
            <ActionChip label="I'm approver" onClick={() => onAssignSelf(selected, 'approver')} />
            <ActionChip label="Viewer" onClick={() => onAssignSelf(selected, 'viewer')} />
          </div>

          {(selected.content?.sections ?? []).map((section) => (
            <div key={section.id} style={{ marginBottom: '1rem' }}>
              <label
                htmlFor={`artifact-section-${section.id}`}
                style={{
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  display: 'block',
                  marginBottom: '0.35rem',
                }}
              >
                {section.heading}
              </label>
              <textarea
                id={`artifact-section-${section.id}`}
                defaultValue={section.bodyMarkdown}
                onBlur={(e) => onSaveSection(selected, section.id, e.target.value)}
                rows={5}
                style={{
                  width: '100%',
                  borderRadius: '10px',
                  border: '1px solid rgba(0,0,0,0.12)',
                  padding: '0.65rem',
                  fontSize: '0.82rem',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          ))}

          <div style={{ borderTop: '1px solid rgba(0,0,0,0.08)', paddingTop: '0.75rem' }}>
            <label
              htmlFor="artifact-team-comment"
              style={{
                fontWeight: 700,
                fontSize: '0.78rem',
                display: 'block',
                marginBottom: '0.35rem',
              }}
            >
              Team comment
            </label>
            <textarea
              id="artifact-team-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              placeholder="Comment for reviewers..."
              style={{
                width: '100%',
                borderRadius: '8px',
                border: '1px solid rgba(0,0,0,0.12)',
                padding: '0.5rem',
              }}
            />
            <button
              type="button"
              onClick={() => onAddComment(selected)}
              style={{ ...draftBtnStyle, marginTop: '0.35rem' }}
            >
              Add comment
            </button>
          </div>
        </>
      )}
    </GlassCard>
  );
}

function ActionChip({
  label,
  onClick,
  busy,
  icon: Icon = FileText,
}: {
  label: string;
  onClick: () => void;
  busy?: boolean;
  icon?: LucideIcon;
}): JSX.Element {
  return (
    <button type="button" disabled={busy} onClick={onClick} style={chipBtnStyle}>
      <Icon size={12} /> {busy ? '...' : label}
    </button>
  );
}

export const draftBtnStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  width: '100%',
  marginBottom: '0.35rem',
  padding: '0.45rem 0.6rem',
  borderRadius: '8px',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
  background: 'var(--ml-color-surface-card, #fff)',
  fontSize: '0.75rem',
  cursor: 'pointer',
};

const chipBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  padding: '0.35rem 0.65rem',
  borderRadius: '999px',
  border: '1px solid rgba(0,0,0,0.12)',
  background: 'var(--ml-color-surface-card, #fff)',
  fontSize: '0.72rem',
  fontWeight: 700,
  cursor: 'pointer',
};
