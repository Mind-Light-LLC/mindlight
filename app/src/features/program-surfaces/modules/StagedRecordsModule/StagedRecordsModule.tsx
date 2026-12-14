import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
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
  SURFACE_ACCENT,
  surfaceGhostButton,
  surfaceIconButton,
  surfaceInput,
  surfacePrimaryButton,
} from '../../surfaceUi';
import {
  daysInCurrentStage,
  describeAge,
  groupByStage,
  moveStagedRecord,
  newStagedRecordData,
  parseStagedRecordData,
  resolveStagedRecordsConfig,
  type StagedRecordData,
} from './stagedRecordsModel';

/**
 * Rows that move through named stages, one column per stage. Stages come from
 * `module.config.stages`; every move is stamped into the row's `stage_log`,
 * which is what lets a card say "12 days" and a later measure count "reached
 * Safety plan within 14 days of Intake". Rows are `program_surface_records`
 * under RLS and are visible to the whole team; notes only some may read belong
 * to the confidential notes part.
 */
export function StagedRecordsModule({ module, programId, nonprofitId }: ProgramSurfaceModuleProps) {
  const config = useMemo(() => resolveStagedRecordsConfig(module), [module]);
  const { user } = useAuthSession() as { user?: { id?: string } | null };
  const by = user?.id ?? null;
  const { records, loading, error, addRecord, editRecord, deleteRecord } = useProgramSurfaceRecords(
    {
      programId,
      nonprofitId,
      moduleId: module.id,
      moduleType: module.type,
    },
  );
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');

  const now = new Date();
  const parsed = useMemo(
    () => records.map((r) => ({ id: r.id, data: parseStagedRecordData(r.data, config) })),
    [records, config],
  );
  const columns = groupByStage(parsed, config);
  const open = parsed.filter(
    (r) => !config.stages.find((s) => s.id === r.data.stage)?.terminal,
  ).length;
  const canSubmit = title.trim().length > 0 && Boolean(nonprofitId);

  const submit = () => {
    if (!canSubmit) return;
    void addRecord({ ...newStagedRecordData({ title, owner }, config, by, new Date()) });
    setTitle('');
    setOwner('');
    setAdding(false);
  };

  const move = (id: string, data: StagedRecordData, toStage: string) => {
    const next = moveStagedRecord(data, toStage, config, by, new Date());
    if (next) void editRecord(id, { ...next });
  };

  return (
    <MlGlassPanel data-testid={`program-module-${module.type}`}>
      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
          <h3 style={{ margin: 0, fontSize: typography.lg, fontWeight: 800, color: INK }}>
            {module.title}
          </h3>
          {records.length > 0 ? (
            <span style={{ fontSize: typography.sm, color: INK_MUTED }}>
              {open} open of {records.length}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            disabled={!nonprofitId}
            style={{
              ...surfaceGhostButton,
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.25rem 0.7rem',
              fontSize: typography.sm,
              cursor: nonprofitId ? 'pointer' : 'not-allowed',
            }}
          >
            <Plus size={12} aria-hidden />
            New {config.rowNoun.toLowerCase()}
          </button>
        </div>

        {adding ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) auto',
              gap: '0.4rem',
              alignItems: 'end',
            }}
          >
            <label style={fieldLabel}>
              <span style={fieldCaption}>{config.rowNoun}</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`${config.rowNoun} 0001`}
                style={surfaceInput}
              />
            </label>
            <label style={fieldLabel}>
              <span style={fieldCaption}>{config.ownerLabel}</span>
              <input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="Initials"
                style={surfaceInput}
              />
            </label>
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              style={{ ...surfacePrimaryButton, opacity: canSubmit ? 1 : 0.6 }}
            >
              Save
            </button>
          </div>
        ) : null}

        {error ? (
          <div style={{ fontSize: typography.sm, color: 'var(--ml-color-danger, #c0392b)' }}>
            {error}
          </div>
        ) : null}

        {loading ? (
          <div style={{ fontSize: typography.sm, color: INK_MUTED }}>Loading the board</div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${config.stages.length}, minmax(0, 1fr))`,
              gap: '0.6rem',
              alignItems: 'start',
            }}
          >
            {columns.map(({ stage, rows }) => (
              <section
                key={stage.id}
                aria-label={stage.label}
                style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', minWidth: 0 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ ...fieldCaption, ...ellipsis, flex: 1 }}>{stage.label}</span>
                  <span
                    style={{ fontSize: typography.xs, fontWeight: typography.bold, color: INK }}
                  >
                    {rows.length}
                  </span>
                </div>
                {rows.map((row) => (
                  <article
                    key={row.id}
                    style={{
                      padding: '0.55rem 0.6rem',
                      borderRadius: radius.lg,
                      border: `1px solid ${LINE}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    <div
                      style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}
                    >
                      <span
                        style={{
                          ...ellipsis,
                          fontSize: typography.base,
                          fontWeight: typography.bold,
                          color: INK,
                        }}
                      >
                        {row.data.title || `${config.rowNoun} ${row.id.slice(0, 4)}`}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${row.data.title || config.rowNoun}`}
                        onClick={() => void deleteRecord(row.id)}
                        style={{ ...surfaceIconButton, fontSize: typography.sm, padding: 0 }}
                      >
                        ×
                      </button>
                    </div>
                    <div style={{ fontSize: typography.xs, color: INK_MUTED }}>
                      <span
                        title={config.ownerLabel}
                        style={{ fontWeight: 800, color: SURFACE_ACCENT }}
                      >
                        {row.data.owner || `No ${config.ownerLabel.toLowerCase()}`}
                      </span>
                      {' · '}
                      {describeAge(daysInCurrentStage(row.data, now)) || 'no date'}
                    </div>
                    <CustomSelect
                      aria-label={`Move ${row.data.title || config.rowNoun} to`}
                      variant="inline"
                      value={row.data.stage}
                      onChange={(e) => move(row.id, row.data, e.target.value)}
                      options={config.stages.map((s) => ({ value: s.id, label: s.label }))}
                      style={{ fontSize: typography.xs }}
                    />
                  </article>
                ))}
              </section>
            ))}
          </div>
        )}
        <div style={{ fontSize: typography.xs, color: INK_MUTED }}>
          Every move is stamped with who and when.
        </div>
      </div>
    </MlGlassPanel>
  );
}

const fieldLabel: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  minWidth: 0,
};
const ellipsis: React.CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};
const fieldCaption: React.CSSProperties = {
  fontSize: typography.xs,
  fontWeight: typography.bold,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: INK_MUTED,
};
