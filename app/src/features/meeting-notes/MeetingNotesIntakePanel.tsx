import React, { useState } from 'react';
import { FileText, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { impactApi } from '@api';

export type MeetingNotesToolId =
  'google_meet' | 'granola' | 'wispr' | 'otter' | 'fathom' | 'fireflies' | 'zoom_ai' | 'manual';

export const MEETING_NOTE_SOURCES: ReadonlyArray<{
  id: MeetingNotesToolId;
  label: string;
  hint: string;
}> = [
  { id: 'google_meet', label: 'Google Meet', hint: 'Notes by Gemini or transcript' },
  { id: 'granola', label: 'Granola', hint: 'Paste Markdown summary' },
  { id: 'wispr', label: 'Wispr Flow', hint: 'Paste dictated voice notes' },
  { id: 'otter', label: 'Otter.ai', hint: 'Meeting summary or transcript' },
  { id: 'fathom', label: 'Fathom', hint: 'Call recap & action items' },
  { id: 'fireflies', label: 'Fireflies', hint: 'Meeting notes & decisions' },
  { id: 'zoom_ai', label: 'Zoom AI', hint: 'AI Companion recap' },
  { id: 'manual', label: 'Manual notes', hint: 'Board or staff minutes' },
];

export interface MeetingNotesIntakePanelProps {
  nonprofitId: string;
  onSaved?: (saved: {
    workspaceFileId: string;
    title: string;
    sourceLabel: string;
    decisions: string[];
  }) => void;
}

export const MeetingNotesIntakePanel: React.FC<MeetingNotesIntakePanelProps> = ({
  nonprofitId,
  onSaved,
}) => {
  const [sourceTool, setSourceTool] = useState<MeetingNotesToolId>('granola');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingMeet, setSyncingMeet] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (content.trim().length < 10) {
      setErrorMessage('Paste at least a short note or decision (10+ characters).');
      return;
    }
    setSaving(true);
    try {
      const res = await impactApi.ingestMeetingNotes({
        nonprofitId,
        title:
          title.trim() ||
          `${MEETING_NOTE_SOURCES.find((s) => s.id === sourceTool)?.label ?? 'Meeting'} notes`,
        sourceTool,
        content: content.trim(),
      });
      if (res.error || !res.data?.ok || !res.data.saved) {
        setErrorMessage(res.error?.message || 'Could not save meeting notes.');
        return;
      }
      const { saved } = res.data;
      setStatusMessage(
        `Saved to Phil context (${saved.sourceLabel}${saved.decisions.length > 0 ? ` · ${saved.decisions.length} decisions detected` : ''}).`,
      );
      setTitle('');
      setContent('');
      onSaved?.({
        workspaceFileId: saved.workspaceFileId,
        title: saved.title,
        sourceLabel: saved.sourceLabel,
        decisions: saved.decisions,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save meeting notes.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncGoogleMeet = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setSyncingMeet(true);
    try {
      const res = await impactApi.syncGoogleMeetNotes(nonprofitId);
      if (res.error || !res.data?.ok) {
        setErrorMessage(
          res.error?.message || 'Connect Google Workspace in Settings to auto-sync Meet notes.',
        );
        return;
      }
      const docs = res.data.docsSynced ?? 0;
      const emails = res.data.emailsSynced ?? 0;
      setStatusMessage(
        `Google Workspace synced (${docs} docs, ${emails} emails checked for meeting notes).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google Meet sync failed.');
    } finally {
      setSyncingMeet(false);
    }
  };

  const activeSource =
    MEETING_NOTE_SOURCES.find((s) => s.id === sourceTool) ?? MEETING_NOTE_SOURCES[0];

  return (
    <div
      style={{
        background: 'var(--ml-color-surface-card)',
        border: '1px solid var(--ml-color-border-subtle)',
        borderRadius: 12,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FileText size={16} style={{ color: 'var(--ml-color-text-primary)' }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
              Add meeting notes to Phil context
            </div>
            <div style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
              Google Meet, Granola, Wispr Flow, Otter, Fathom, Fireflies, or Zoom AI
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSyncGoogleMeet}
          disabled={syncingMeet}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 8,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-bg-elevated)',
            color: 'var(--ml-color-text-primary)',
            fontSize: 12,
            fontWeight: 500,
            cursor: syncingMeet ? 'wait' : 'pointer',
          }}
        >
          <RefreshCw size={13} />
          {syncingMeet ? 'Syncing Google Meet...' : 'Sync Google Meet'}
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {MEETING_NOTE_SOURCES.map((src) => {
          const selected = src.id === sourceTool;
          return (
            <button
              key={src.id}
              type="button"
              onClick={() => setSourceTool(src.id)}
              aria-pressed={selected}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: selected ? 600 : 500,
                border: selected
                  ? '1px solid var(--ml-color-text-primary)'
                  : '1px solid var(--ml-color-border-subtle)',
                background: selected ? 'var(--ml-color-bg-elevated)' : 'transparent',
                color: selected ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
                cursor: 'pointer',
              }}
            >
              {src.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`Meeting title (e.g. Weekly Pantry Sync · ${activeSource.label})`}
          aria-label="Meeting title"
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-bg-app)',
            color: 'var(--ml-color-text-primary)',
            fontSize: 13,
          }}
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
          placeholder={`${activeSource.hint}. Paste decisions, upcoming goals, or action items so Phil drafts from what your team actually discussed.`}
          aria-label="Meeting notes content"
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-bg-app)',
            color: 'var(--ml-color-text-primary)',
            fontSize: 13,
            resize: 'vertical',
          }}
        />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 11, color: 'var(--ml-color-text-muted)' }}>
            Saved to Memory & Files and read automatically by Phil and campaign drafts.
          </span>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: '7px 14px',
              borderRadius: 8,
              border: 'none',
              background: 'var(--ml-color-text-primary)',
              color: 'var(--ml-color-bg-app)',
              fontSize: 12,
              fontWeight: 600,
              cursor: saving ? 'wait' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Save to Phil context'}
          </button>
        </div>
      </form>

      {statusMessage && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'var(--ml-color-success-ink)',
          }}
        >
          <CheckCircle2 size={14} />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'var(--ml-color-warning-ink)',
          }}
        >
          <AlertCircle size={14} />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
