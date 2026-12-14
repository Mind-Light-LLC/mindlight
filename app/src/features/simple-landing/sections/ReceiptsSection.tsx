/**
 * "Every number shows its receipts" — the provenance section.
 *
 * One Phil answer set like a typewritten memo, where every figure wears a
 * citation pill; hovering a pill lights the matching source row beneath (pure
 * CSS via :has(), degrades to no-glow). Mirrors the product's cite-or-strip
 * rule: uncited claims get stripped, not shipped.
 */
import React from 'react';
import { FileText, Landmark, UserRound } from 'lucide-react';

import { SectionHeader, SectionShell, VIG, tint } from './vignetteShared';
import { mediaBelow } from '@styles/breakpoints';

const GOLD = VIG.goldDeep;

interface SourceRow {
  key: string;
  icon: React.ComponentType<{ size?: number | string; strokeWidth?: number | string }>;
  label: string;
  detail: string;
  amount: string;
}

const SOURCES: SourceRow[] = [
  {
    key: 's1',
    icon: Landmark,
    label: 'Donations ledger',
    detail: 'Q2 rollup · 214 gifts',
    amount: '$48,200',
  },
  {
    key: 's2',
    icon: FileText,
    label: 'Award terms · MLF-2026-014',
    detail: 'restriction clause §3',
    amount: '$22,100',
  },
  {
    key: 's3',
    icon: UserRound,
    label: 'Donor record · gift #4821',
    detail: 'cleared May 12',
    amount: '$5,000',
  },
];

function Pill({ n, children }: { n: 1 | 2 | 3; children: React.ReactNode }): JSX.Element {
  return <span className={`rc-pill rc-p${n}`}>{children}</span>;
}

const RECEIPTS_CSS = `
.rc-memo { position: relative; }
.rc-pill { display: inline-flex; align-items: center; margin: 0 0.15rem; padding: 1px 8px;
  border-radius: 999px; font-family: ${VIG.sans}; font-size: 11px; font-weight: 800;
  letter-spacing: 0.01em; color: ${GOLD}; background: ${tint(VIG.gold, 0.12)};
  border: 1px solid ${tint(VIG.gold, 0.35)}; cursor: default; white-space: nowrap;
  transform: translateY(-1px); }
.rc-row { transition: box-shadow 160ms ease, border-color 160ms ease, background 160ms ease; }
.rc:has(.rc-p1:hover) .rc-r1, .rc:has(.rc-p2:hover) .rc-r2, .rc:has(.rc-p3:hover) .rc-r3 {
  border-color: ${tint(VIG.gold, 0.55)}; background: ${tint(VIG.gold, 0.07)};
  box-shadow: 0 2px 14px ${tint(VIG.gold, 0.22)}; }
@media ${mediaBelow('lg')} { .rc-grid { grid-template-columns: minmax(0, 1fr) !important; } }
`;

export default function ReceiptsSection(): JSX.Element {
  return (
    <SectionShell id="receipts">
      <style>{RECEIPTS_CSS}</style>
      <SectionHeader
        eyebrow="Provenance"
        title="Every number shows its receipts"
        sub="If Phil can’t cite it, Phil doesn’t say it. Ask about your finances and the sources come attached."
      />
      <div
        className="rc rc-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)',
          gap: 'clamp(1rem, 2.5vw, 1.75rem)',
          alignItems: 'stretch',
        }}
      >
        <figure
          className="rc-memo"
          style={{
            margin: 0,
            padding: 'clamp(1.25rem, 2.5vw, 1.75rem)',
            background: VIG.card,
            border: `1px solid ${VIG.borderStrong}`,
            borderRadius: 16,
            boxShadow: '0 1px 2px rgba(26, 26, 23, 0.05), 0 14px 34px rgba(26, 26, 23, 0.06)',
          }}
        >
          <figcaption
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: '0.9rem',
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: VIG.faint,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: VIG.gold,
                boxShadow: `0 0 8px ${tint(VIG.gold, 0.6)}`,
              }}
            />
            Phil · answered in your workspace
          </figcaption>
          <p
            style={{
              margin: 0,
              fontFamily: VIG.serif,
              fontSize: 'clamp(1.15rem, 2vw, 1.45rem)',
              lineHeight: 1.75,
              color: VIG.ink,
              fontWeight: 500,
              letterSpacing: '-0.005em',
            }}
          >
            You raised $48,200 last quarter <Pill n={1}>donations · Q2</Pill>. $22,100 of it is
            restricted to Youth Mentorship <Pill n={2}>award terms</Pill>, and your largest gift,
            $5,000, cleared on May 12 <Pill n={3}>donor record</Pill>.
          </p>
          <p style={{ margin: '1rem 0 0', fontSize: 11.5, color: VIG.faint, fontWeight: 600 }}>
            Illustrative workspace data. Hover a citation to see where it points.
          </p>
        </figure>

        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}
        >
          {SOURCES.map((s, i) => {
            const Icon = s.icon;
            return (
              <div
                key={s.key}
                className={`rc-row rc-r${i + 1}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 14px',
                  background: VIG.surface,
                  border: `1px solid ${VIG.border}`,
                  borderRadius: 12,
                }}
              >
                <span
                  style={{
                    flex: 'none',
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: GOLD,
                    background: tint(VIG.gold, 0.12),
                    border: `1px solid ${tint(VIG.gold, 0.25)}`,
                  }}
                >
                  <Icon size={15} strokeWidth={2.2} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 13,
                      fontWeight: 700,
                      color: VIG.ink,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {s.label}
                  </span>
                  <span
                    style={{ display: 'block', fontSize: 11.5, color: VIG.muted, fontWeight: 600 }}
                  >
                    {s.detail}
                  </span>
                </span>
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: 13,
                    fontWeight: 800,
                    color: VIG.ink,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {s.amount}
                </span>
              </div>
            );
          })}
          <p style={{ margin: '0.25rem 0 0', fontSize: 12, color: VIG.muted, fontWeight: 600 }}>
            Claims without a source get stripped before they reach you. That rule is enforced in the
            engine, not the marketing.
          </p>
        </div>
      </div>
    </SectionShell>
  );
}
