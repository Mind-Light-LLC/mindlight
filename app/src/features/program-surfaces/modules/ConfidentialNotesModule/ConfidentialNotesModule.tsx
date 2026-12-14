import { useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect/CustomSelect';
import { MlGlassPanel } from '@components/ui/MlGlassPanel/MlGlassPanel';
import { radius, typography } from '@styles/tokens';
import { useAuthSession } from '@/contexts/AuthContext';

import { useProgramSurfaceRecords } from '../../hooks/useProgramSurfaceRecords';
import type { ProgramSurfaceModuleProps } from '../../registry/moduleRegistry';
import {
  INK,
  INK_MUTED,
  LINE,
  surfaceIconButton,
  surfaceInput,
  surfacePanel,
  surfacePrimaryButton,
  surfaceTextarea,
} from '../../surfaceUi';
import { useProgramSurfaceNotes } from './useProgramSurfaceNotes';

/**
 * Notes only some people may read: the author, the attached record's owner,
 * and org leadership. That is the SELECT policy on `program_surface_notes`;
 * this panel states it and never widens or narrows it. Phil does not read
 * them because no server-side code names the table, and a test fails the
 * build if one does. `config.for` names the staged-records board a note can
 * attach to.
 */
export function ConfidentialNotesModule({
  module,
  programId,
  nonprofitId,
}: ProgramSurfaceModuleProps) {
  const forModuleId =
    typeof module.config.for === 'string' && module.config.for.trim()
      ? module.config.for.trim()
      : '';
  const { user } = useAuthSession() as { user?: { id?: string } | null };
  const me = user?.id ?? null;
  const { notes, loading, error, addNote, removeNote } = useProgramSurfaceNotes({
    nonprofitId,
    programId,
    moduleId: module.id,
  });
  const board = useProgramSurfaceRecords({
    programId,
    nonprofitId,
    moduleId: forModuleId,
    moduleType: 'staged_records',
  });
  const titles = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of board.records) {
      const title = typeof r.data.title === 'string' ? r.data.title : '';
      map.set(r.id, title || `Record ${r.id.slice(0, 4)}`);
    }
    return map;
  }, [board.records]);

  const [recordId, setRecordId] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const canSave = body.trim().length > 0 && Boolean(nonprofitId) && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const ok = await addNote(recordId || null, body);
    setSaving(false);
    if (ok) setBody('');
  };

  return (
    <MlGlassPanel data-testid={`program-module-${module.type}`}>
      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Lock size={14} aria-hidden style={{ color: INK_MUTED }} />
          <h3 style={{ margin: 0, fontSize: typography.lg, fontWeight: 800, color: INK }}>
            {module.title}
          </h3>
          {notes.length > 0 ? (
            <span style={{ fontSize: typography.sm, color: INK_MUTED }}>
              {notes.length} you can see
            </span>
          ) : null}
        </div>
        <p style={{ margin: 0, fontSize: typography.sm, color: INK_MUTED, lineHeight: 1.45 }}>
          Visible to the note&rsquo;s author, the record&rsquo;s owner, and program leadership. Not
          exported. Not read by Phil.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {forModuleId ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={caption}>About</span>
              <CustomSelect
                aria-label="Which record this note is about"
                value={recordId}
                onChange={(e) => setRecordId(e.target.value)}
                options={[
                  { value: '', label: 'This tool, not one record' },
                  ...board.records.map((r) => ({ value: r.id, label: titles.get(r.id) ?? r.id })),
                ]}
                style={surfaceInput}
              />
            </div>
          ) : null}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={caption}>New note</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="What happened, in your words"
              maxLength={4000}
              style={surfaceTextarea}
            />
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button
              type="button"
              onClick={() => void save()}
              disabled={!canSave}
              style={{ ...surfacePrimaryButton, opacity: canSave ? 1 : 0.6 }}
            >
              {saving ? 'Saving' : 'Save note'}
            </button>
            <span style={{ fontSize: typography.xs, color: INK_MUTED }}>
              A correction is a new note.
            </span>
          </div>
        </div>

        {error ? (
          <div style={{ fontSize: typography.sm, color: 'var(--ml-color-danger, #c0392b)' }}>
            {error}
          </div>
        ) : null}

        {loading ? (
          <div style={{ fontSize: typography.sm, color: INK_MUTED }}>Loading notes</div>
        ) : notes.length === 0 ? (
          <div
            style={{
              ...surfacePanel,
              padding: '0.85rem',
              fontSize: typography.base,
              color: INK_MUTED,
            }}
          >
            No notes you can see yet.
          </div>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            {notes.map((note) => (
              <li
                key={note.id}
                style={{
                  padding: '0.6rem 0.7rem',
                  borderRadius: radius.lg,
                  border: `1px solid ${LINE}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    fontSize: typography.xs,
                    color: INK_MUTED,
                  }}
                >
                  <span>
                    {note.record_id ? `${titles.get(note.record_id) ?? 'A record'} · ` : ''}
                    {note.created_by && note.created_by === me ? 'You' : 'A teammate'}
                  </span>
                  <span>{formatWhen(note.created_at)}</span>
                </div>
                <div
                  style={{
                    fontSize: typography.base,
                    color: INK,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.45,
                  }}
                >
                  {note.body}
                </div>
                {note.created_by && note.created_by === me ? (
                  <button
                    type="button"
                    onClick={() => void removeNote(note.id)}
                    style={{
                      ...surfaceIconButton,
                      alignSelf: 'flex-start',
                      fontSize: typography.xs,
                      padding: 0,
                    }}
                  >
                    Remove
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </MlGlassPanel>
  );
}

function formatWhen(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const caption: React.CSSProperties = {
  fontSize: typography.xs,
  fontWeight: typography.bold,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: INK_MUTED,
};
