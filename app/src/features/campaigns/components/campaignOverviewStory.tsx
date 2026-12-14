import type { CSSProperties } from 'react';

export interface OverviewStoryLead {
  name?: string;
  description?: string | null;
  goal?: number | null;
  raised?: number | null;
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  donorCount?: number | null;
  donor_count?: number | null;
  program_name?: string;
  public_giving_enabled?: boolean | null;
  document_content?: { word_count?: number | null; html?: string | null } | null;
}

function recordedAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function formatRecordedDay(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const OverviewStoryCard = ({
  lead,
  onReadCase,
}: {
  lead?: OverviewStoryLead;
  onReadCase: () => void;
}) => {
  const goal = recordedAmount(lead?.goal);
  const raised = recordedAmount(lead?.raised);
  const pct =
    goal !== null && goal > 0 && raised !== null
      ? Math.min(100, Math.round((raised / goal) * 100))
      : null;
  const gifts = recordedAmount(lead?.donorCount ?? lead?.donor_count);
  const start = formatRecordedDay(lead?.start_date);
  const end = formatRecordedDay(lead?.end_date);
  const range = start && end ? `${start} to ${end}` : start || end;
  const status = typeof lead?.status === 'string' ? lead.status.trim() : '';
  const description = typeof lead?.description === 'string' ? lead.description.trim() : '';
  const program = typeof lead?.program_name === 'string' ? lead.program_name.trim() : '';
  const words = recordedAmount(lead?.document_content?.word_count);
  const html = lead?.document_content?.html;
  const hasCase = (words !== null && words > 0) || (typeof html === 'string' && html.trim() !== '');
  const raisedLabel = raised === null ? 'Raised not recorded' : formatUsd(raised);
  const goalLabel = goal === null ? 'Goal not set' : formatUsd(goal);
  const giftLabel =
    gifts === null ? 'Gift count not recorded' : `${gifts} ${gifts === 1 ? 'gift' : 'gifts'}`;

  return (
    <div style={S.card}>
      <div style={S.topRow}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={S.eyebrow}>
              {status ? status.replace(/_/g, ' ').toUpperCase() : 'CAMPAIGN'}
              {range ? ` · ${range}` : ''}
            </span>
          </div>
          <h2 style={S.h2}>{lead?.name?.trim() || 'Untitled campaign'}</h2>
          <div style={{ fontSize: 13, color: 'var(--ml-color-text-muted)' }}>
            {description || 'No description is saved for this campaign.'}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={S.bigNum}>{raisedLabel}</div>
          <div style={S.mono}>
            of {goalLabel}
            {pct !== null ? ` · ${pct} percent` : ''} · {giftLabel}
          </div>
        </div>
      </div>
      <div style={S.barTrack}>
        <div
          style={{
            width: `${pct ?? 0}%`,
            height: '100%',
            background: 'var(--ws-accent)',
            borderRadius: 999,
          }}
        />
      </div>
      <div style={S.grid3}>
        <div>
          <div style={S.mono}>Program</div>
          <div style={S.cellTitle}>{program || 'No program is linked'}</div>
          <div style={S.cellSub}>Taken from the campaign record.</div>
        </div>
        <div>
          <div style={S.mono}>Dates</div>
          <div style={S.cellTitle}>{range || 'No dates are saved'}</div>
          <div style={S.cellSub}>Start and end come from this campaign only.</div>
        </div>
        <div>
          <div style={S.mono}>Where gifts land</div>
          <div style={S.cellTitle}>{program || 'No fund is named'}</div>
          <div style={S.cellSub}>
            {lead?.public_giving_enabled === true
              ? 'The public giving page is on.'
              : lead?.public_giving_enabled === false
                ? 'The public giving page is off.'
                : 'Public giving is not recorded here.'}
          </div>
        </div>
      </div>
      <div style={S.philBox}>
        <span style={S.caseNote}>
          {hasCase
            ? `A case is saved${words !== null && words > 0 ? ` (${words} words)` : ''}. Open it to read what was written.`
            : 'No case for support is saved yet. Write one in the case builder. Nothing on this card is a draft.'}
        </span>
        <button type="button" onClick={onReadCase} style={S.readBtn}>
          {hasCase ? 'Open the case' : 'Write the case'}
        </button>
      </div>
    </div>
  );
};

const mono = '"JetBrains Mono", monospace';
const serif = '"Fraunces", Georgia, serif';
const bdr = '1px solid var(--ml-color-border-subtle)';
const S: Record<string, CSSProperties> = {
  card: {
    background: 'var(--ml-color-surface-card)',
    border: bdr,
    borderRadius: 12,
    padding: 24,
  },
  topRow: { display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
  eyebrow: {
    fontFamily: mono,
    fontSize: 10,
    color: 'var(--ws-accent-ink)',
    letterSpacing: '0.08em',
  },
  h2: {
    fontFamily: serif,
    fontSize: 26,
    fontWeight: 500,
    color: 'var(--ml-color-text-primary)',
    margin: '6px 0 4px',
  },
  bigNum: { fontFamily: serif, fontSize: 30, color: 'var(--ml-color-text-primary)' },
  mono: { fontFamily: mono, fontSize: 11, color: 'var(--ml-color-text-muted)' },
  barTrack: {
    width: '100%',
    height: 10,
    borderRadius: 99,
    background: 'var(--ml-color-bg-elevated)',
    overflow: 'hidden',
  },
  grid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 16,
    paddingTop: 12,
    marginTop: 12,
    borderTop: bdr,
  },
  cellTitle: { fontSize: 14, fontWeight: 500, color: 'var(--ml-color-text-primary)', marginTop: 4 },
  cellSub: { fontSize: 12, color: 'var(--ml-color-text-muted)' },
  philBox: {
    background: 'var(--ml-color-bg-elevated)',
    border: bdr,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  caseNote: {
    fontSize: 13,
    color: 'var(--ml-color-text-muted)',
    lineHeight: 1.5,
    flex: 1,
  },
  readBtn: {
    padding: '6px 12px',
    borderRadius: 6,
    background: 'var(--ml-color-surface-card)',
    border: bdr,
    fontSize: 12,
    cursor: 'pointer',
  },
};
