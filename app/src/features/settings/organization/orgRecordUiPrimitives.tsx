import { useState, type ComponentProps, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import type { OrgAssertionRow } from '@api';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsField, SETTINGS_THEME as T, SETTINGS_TYPE as TY } from '../shell';

export type SelOpt = NonNullable<ComponentProps<typeof CustomSelect>['options']>[number];
export const ORG_GRID = 'grid gap-3 py-2';
export const ORG_GRID_STYLE: CSSProperties = {
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
};
export const orgS = {
  lbl: { color: T.ink, ...TY.label } as CSSProperties,
  div: { borderTop: `1px solid ${T.divider}` } as CSSProperties,
  ban: {
    borderRadius: T.radiusField,
    background: T.field,
    border: `1px solid ${T.warning}`,
    color: T.ink,
    ...TY.caption,
  } as CSSProperties,
  chip: (gold?: boolean): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.15rem 0.65rem',
    borderRadius: T.radiusPill,
    background: gold ? T.goldSoft : T.field,
    border: `1px solid ${T.borderSubtle}`,
    color: gold ? T.goldInk : T.ink,
    fontSize: gold ? '0.72rem' : '0.78rem',
  }),
};
export const orgBtn = (label: string, onClick: () => void, sec = false, disabled?: boolean) => (
  <SettingsCtaButton
    type="button"
    variant={sec ? 'secondary' : 'primary'}
    size="compact"
    disabled={disabled}
    onClick={onClick}
  >
    {label}
  </SettingsCtaButton>
);
export const orgSel = (
  id: string,
  lbl: string,
  opts: readonly SelOpt[],
  onChange: (v: string) => void,
  value: string,
  disabled: boolean,
  placeholder?: string,
) => (
  <div key={id}>
    <label htmlFor={id} style={orgS.lbl} className="block mb-1">
      {lbl}
    </label>
    <CustomSelect
      id={id}
      options={[...opts]}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e: { target: { value: string } }) => onChange(e.target.value)}
    />
  </div>
);
export const ProvChip = ({ row }: { row?: OrgAssertionRow }) =>
  row ? (
    <span style={orgS.chip(row.provided_or_inferred === 'provided')}>
      {row.provided_or_inferred === 'provided' ? 'Provided' : `Inferred · ${row.source_system}`}
    </span>
  ) : null;

export function ChipList({
  id,
  lbl,
  items,
  ph,
  ed,
  busy,
  onSave,
}: {
  id: string;
  lbl: string;
  items: readonly string[];
  ph: string;
  ed: boolean;
  busy: boolean;
  onSave: (n: string[]) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState('');
  const add = async () => {
    const v = draft.trim();
    if (v && !items.includes(v) && (await onSave([...items, v]))) setDraft('');
  };
  return (
    <div style={{ paddingTop: '0.25rem' }}>
      <div className="flex flex-wrap gap-xs mb-sm">
        {items.map((it) => (
          <span key={it} style={orgS.chip()}>
            {it}
            {ed && (
              <button
                type="button"
                aria-label={`Remove ${it}`}
                disabled={busy}
                onClick={() => void onSave(items.filter((x) => x !== it))}
                style={{
                  color: T.muted,
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                }}
              >
                <X size={12} aria-hidden />
              </button>
            )}
          </span>
        ))}
      </div>
      {ed && (
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex-1" style={{ minWidth: 220 }}>
            <SettingsField
              id={id}
              label={lbl}
              value={draft}
              onChange={setDraft}
              placeholder={ph}
              disabled={busy}
            />
          </div>
          {orgBtn('Add', () => void add(), true, busy || !draft.trim())}
        </div>
      )}
    </div>
  );
}
