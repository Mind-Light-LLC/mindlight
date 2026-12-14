import { useState } from 'react';
import { Plus } from 'lucide-react';
import DatePicker from '@components/ui/DatePicker';
import { MlGlassPanel } from '@components/ui/MlGlassPanel/MlGlassPanel';
import { colors, radius, typography } from '@styles/tokens';

import { useProgramSurfaceRecords } from '../hooks/useProgramSurfaceRecords';
import type { ProgramSurfaceModuleProps } from '../registry/moduleRegistry';
import { fieldText, resolveRecordsSpec, type RecordFieldSpec } from './recordFieldSpec';

const INK = 'var(--ml-color-text-primary, #111827)';
const MUTED = 'var(--ml-color-text-muted, #64748b)';
const LINE = 'var(--ml-color-border-subtle, rgba(0,0,0,0.08))';

/**
 * One renderer for every records-bearing tool, driven by the field spec.
 *
 * Field sites was 32 lines that hardcoded "No field sites yet", so it could
 * never hold a field site. Volunteer shifts was 19 lines printing a cadence
 * word. Both looked like tools and captured nothing, and a third bespoke module
 * for the next type would have produced a third placard.
 *
 * The shape is data (`recordFieldSpec`), the storage is the shared
 * `program_surface_records` table under RLS, and the rows a tool captures are
 * read back by `useProgramRecordRollup` so the metric row above can count them.
 * That is the whole point: a tool nobody can read from is a form, not a tool.
 */
export function RecordsModule({ module, programId, nonprofitId }: ProgramSurfaceModuleProps) {
  const spec = resolveRecordsSpec(module);
  const { records, loading, error, addRecord, deleteRecord } = useProgramSurfaceRecords({
    programId,
    nonprofitId,
    moduleId: module.id,
    moduleType: module.type,
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);

  if (!spec) return null;
  const required = spec.fields.filter((f) => f.required);
  const canSubmit = required.every((f) => (draft[f.key] ?? '').trim().length > 0);

  const submit = () => {
    if (!canSubmit || !nonprofitId) return;
    const payload: Record<string, unknown> = {};
    for (const field of spec.fields) {
      const raw = (draft[field.key] ?? '').trim();
      if (!raw) continue;
      payload[field.key] = field.type === 'number' ? Number(raw) : raw;
    }
    void addRecord(payload);
    setDraft({});
    setAdding(false);
  };

  return (
    <MlGlassPanel data-testid={`program-module-${module.type}`}>
      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
          <h3 style={{ margin: 0, fontSize: typography.lg, fontWeight: 800, color: INK }}>
            {module.title}
          </h3>
          {records.length > 0 ? (
            <span style={{ fontSize: typography.sm, color: MUTED }}>
              {records.length} row{records.length === 1 ? '' : 's'}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            disabled={!nonprofitId}
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.25rem 0.7rem',
              borderRadius: radius.pill,
              border: `1px solid ${LINE}`,
              background: 'transparent',
              color: INK,
              fontSize: typography.sm,
              fontWeight: typography.bold,
              cursor: nonprofitId ? 'pointer' : 'not-allowed',
            }}
          >
            <Plus size={12} aria-hidden />
            {spec.addLabel}
          </button>
        </div>

        {adding ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${spec.fields.length}, minmax(0, 1fr)) auto`,
              gap: '0.4rem',
              alignItems: 'end',
            }}
          >
            {spec.fields.map((field) => (
              <FieldInput
                key={field.key}
                field={field}
                value={draft[field.key] ?? ''}
                onChange={(v) => setDraft((d) => ({ ...d, [field.key]: v }))}
              />
            ))}
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              style={{
                padding: '0.42rem 0.85rem',
                borderRadius: radius.md,
                border: 'none',
                background: canSubmit ? colors.successDark : LINE,
                color: canSubmit ? '#ffffff' : MUTED,
                fontSize: typography.sm,
                fontWeight: typography.bold,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              Save
            </button>
          </div>
        ) : null}

        {error ? <div style={{ fontSize: typography.sm, color: colors.error }}>{error}</div> : null}

        {loading ? (
          <div style={{ fontSize: typography.sm, color: MUTED }}>Loading records</div>
        ) : records.length === 0 ? (
          <div
            style={{
              padding: '0.85rem',
              borderRadius: radius.lg,
              background: colors.overlay3,
              fontSize: typography.base,
              color: MUTED,
            }}
          >
            {spec.emptyLabel}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: typography.base }}>
            <thead>
              <tr>
                {spec.fields.map((f) => (
                  <th key={f.key} style={headCell(f)}>
                    {f.label}
                  </th>
                ))}
                <th style={{ ...headCell(), width: 28 }} aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  {spec.fields.map((f) => (
                    <td key={f.key} style={bodyCell(f)}>
                      {fieldText(record.data, f) || '--'}
                    </td>
                  ))}
                  <td style={{ ...bodyCell(), textAlign: 'right' }}>
                    <button
                      type="button"
                      aria-label={`Remove ${fieldText(record.data, spec.fields[0]) || 'row'}`}
                      onClick={() => void deleteRecord(record.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: MUTED,
                        cursor: 'pointer',
                        fontSize: typography.sm,
                      }}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </MlGlassPanel>
  );
}

function headCell(field?: RecordFieldSpec): React.CSSProperties {
  return {
    textAlign: field?.type === 'number' ? 'right' : 'left',
    fontSize: typography.xs,
    fontWeight: typography.bold,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: MUTED,
    padding: '0 0 0.35rem',
    borderBottom: `1px solid ${LINE}`,
  };
}

function bodyCell(field?: RecordFieldSpec): React.CSSProperties {
  return {
    textAlign: field?.type === 'number' ? 'right' : 'left',
    padding: '0.38rem 0',
    color: INK,
    borderBottom: `1px solid ${LINE}`,
    fontVariantNumeric: field?.type === 'number' ? 'tabular-nums' : undefined,
  };
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: RecordFieldSpec;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span
        style={{
          fontSize: typography.xs,
          fontWeight: typography.bold,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: MUTED,
        }}
      >
        {field.label}
      </span>
      {field.type === 'date' ? (
        <DatePicker aria-label={field.label} value={value} onChange={onChange} />
      ) : (
        <input
          type={field.type === 'number' ? 'number' : 'text'}
          value={value}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: '100%',
            padding: '0.4rem 0.55rem',
            borderRadius: radius.md,
            border: `1px solid ${LINE}`,
            background: 'var(--ml-color-bg-surface, #ffffff)',
            color: INK,
            fontSize: typography.base,
            fontFamily: typography.family,
          }}
        />
      )}
    </label>
  );
}
