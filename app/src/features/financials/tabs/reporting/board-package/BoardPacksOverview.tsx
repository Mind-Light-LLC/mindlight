import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, History } from 'lucide-react';
import { orgReportArtifactsApi } from '@api';
import { letterheadFrom } from '@lib/export/reportStandards';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { completedMonths } from './period';

export interface BoardPacksOverviewProps {
  nonprofit?: (Record<string, unknown> & { id?: string; name?: string }) | null;
  nonprofitId?: string | null;
  onOpenReport?: ((artifactId: string) => void) | null;
  now?: Date;
}

interface PastPackItem {
  id: string;
  title: string;
  version: number;
  lifecycleState: string;
  updatedAt: string;
}

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.65rem 0.75rem',
  borderRadius: '0.75rem',
  background: 'color-mix(in srgb, var(--ml-color-text-primary) 4%, transparent)',
};

const highlightRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.85rem',
  padding: '0.85rem 1rem',
  borderRadius: '0.85rem',
  background: 'color-mix(in srgb, var(--ml-workspace-accent) 8%, transparent)',
  border: '1px solid color-mix(in srgb, var(--ml-workspace-accent) 22%, transparent)',
};

const titleStyle: React.CSSProperties = {
  fontSize: '0.86rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary)',
};

const detailStyle: React.CSSProperties = {
  fontSize: '0.76rem',
  color: 'var(--ml-color-text-muted)',
  marginTop: '0.1rem',
  lineHeight: 1.45,
};

const actionBtnStyle: React.CSSProperties = {
  height: '36px',
  padding: '0 1rem',
  borderRadius: '9999px',
  border: 0,
  background: 'var(--ml-color-accent-gold)',
  color: 'var(--ml-color-accent-gold-ink)',
  fontSize: '0.78rem',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const linkBtnStyle: React.CSSProperties = {
  border: 0,
  background: 'transparent',
  color: 'var(--ml-color-accent-gold)',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
  padding: '0.25rem 0.4rem',
  minHeight: '36px',
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
};

function openPhilPrompt(prompt: string, sourceContext: string) {
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt,
        modeKey: 'phil',
        sourceContext,
      },
    }),
  );
}

function formatShortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Board 26 ("Finances, Board Reports segment"):
 * Next pack as a Phil draft with sign-offs alongside Past packs and the
 * letterhead standard from Settings.
 */
export default function BoardPacksOverview({
  nonprofit,
  nonprofitId,
  onOpenReport = null,
  now,
}: BoardPacksOverviewProps) {
  const months = useMemo(() => completedMonths(now), [now]);
  const latestMonth = months[0]?.label ?? 'this period';
  const letterhead = useMemo(() => letterheadFrom(nonprofit ?? null), [nonprofit]);
  const reviewerName = letterhead.standards.reviewer.name.trim();
  const reviewerTitle = letterhead.standards.reviewer.title.trim() || 'Treasurer';
  const signerName = letterhead.standards.signer.name.trim();
  const signerTitle = letterhead.standards.signer.title.trim() || 'Executive director';

  const [pastPacks, setPastPacks] = useState<PastPackItem[]>([]);
  const [packsError, setPacksError] = useState<string | null>(null);

  useEffect(() => {
    if (!nonprofitId) {
      setPastPacks([]);
      setPacksError(null);
      return undefined;
    }
    let cancelled = false;
    void orgReportArtifactsApi
      .list(nonprofitId)
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setPacksError(res.error.message);
          setPastPacks([]);
          return;
        }
        const items: PastPackItem[] = (res.data ?? []).slice(0, 3).map((row) => ({
          id: String(row.id ?? ''),
          title: String(row.title || 'Board pack'),
          version: Number(row.version ?? 1),
          lifecycleState: String(row.lifecycle_state ?? 'draft'),
          updatedAt: String(row.updated_at ?? ''),
        }));
        setPastPacks(items);
        setPacksError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setPacksError('Saved board packs could not be loaded.');
          setPastPacks([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const latestSavedPack = pastPacks[0] ?? null;

  return (
    <div className={cardStyles.twoColEven} data-testid="board-packs-overview">
      <FinanceCard
        icon={BookOpen}
        title="Next pack"
        trailing="Phil drafts, you approve"
        data-testid="next-board-pack-card"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={highlightRowStyle}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={titleStyle}>Phil drafts sections from {latestMonth} statements</div>
              <div style={detailStyle}>
                Cash, funds, program spend, grants, donors, events. Every figure links to its
                recorded rows.
              </div>
            </div>
            <button
              type="button"
              style={actionBtnStyle}
              onClick={() => {
                if (latestSavedPack && onOpenReport) {
                  onOpenReport(latestSavedPack.id);
                } else {
                  openPhilPrompt(
                    `Prepare our ${latestMonth} board pack draft from recorded transactions, gifts, and cash balances.`,
                    'financials:reports:next-pack',
                  );
                }
              }}
            >
              Read the draft
            </button>
          </div>

          <div style={rowStyle} data-testid="board-pack-signoff-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={titleStyle}>Treasurer sign-off</div>
              <div style={detailStyle}>
                {reviewerName
                  ? `${reviewerName} (${reviewerTitle}) approves before distribution.`
                  : `${reviewerTitle} approves from the board portal or by text. Set reviewer in Settings, Report standards.`}
              </div>
            </div>
          </div>

          <div style={rowStyle} data-testid="board-pack-narrative-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={titleStyle}>Narrative, executive director</div>
              <div style={detailStyle}>
                {signerName
                  ? `One paragraph for ${signerName} (${signerTitle}). Phil will draft from your Home notes if you want.`
                  : 'One paragraph. Phil will draft from your Home notes if you want.'}
              </div>
            </div>
            <button
              type="button"
              style={linkBtnStyle}
              onClick={() =>
                openPhilPrompt(
                  `Draft a one-paragraph executive director narrative for the ${latestMonth} board pack.`,
                  'financials:reports:ed-narrative',
                )
              }
            >
              Ask Phil
            </button>
          </div>
        </div>
      </FinanceCard>

      <FinanceCard
        icon={History}
        title="Past packs"
        trailing="Report standards from Settings apply"
        data-testid="past-board-packs-card"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {packsError ? (
            <div role="alert" style={detailStyle}>
              {packsError}
            </div>
          ) : pastPacks.length > 0 ? (
            pastPacks.map((pack) => (
              <div key={pack.id} style={rowStyle} data-testid="past-board-pack-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={titleStyle}>{pack.title}</div>
                  <div style={detailStyle}>
                    Version {pack.version} · {pack.lifecycleState}
                    {pack.updatedAt ? ` · Saved ${formatShortDate(pack.updatedAt)}` : ''}
                  </div>
                </div>
                {onOpenReport ? (
                  <button type="button" style={linkBtnStyle} onClick={() => onOpenReport(pack.id)}>
                    Open
                  </button>
                ) : null}
              </div>
            ))
          ) : (
            <div style={rowStyle} data-testid="past-board-packs-empty">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={titleStyle}>No saved board packs yet</div>
                <div style={detailStyle}>
                  Packs you prepare below save as numbered revisions here and in the Reports studio.
                </div>
              </div>
            </div>
          )}

          <div style={rowStyle} data-testid="board-pack-letterhead-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={titleStyle}>Letterhead, signers and footer</div>
              <div style={detailStyle}>
                {reviewerName || signerName
                  ? `Configured for ${letterhead.displayName} in Settings, Organization profile.`
                  : 'Set once in Settings, Organization profile.'}
              </div>
            </div>
          </div>
        </div>
      </FinanceCard>
    </div>
  );
}
