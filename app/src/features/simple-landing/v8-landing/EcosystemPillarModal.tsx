import React, { useState } from 'react';
import { X } from 'lucide-react';
import styles from './landingEcosystemBento.module.css';
import shellStyles from './landingShell.module.css';

export type PillarModalKind = 'ownership' | 'roles' | 'community';

const ROLE_GRAPH_FLOWS: Record<
  string,
  { accent: string; sends: readonly string[]; receives: readonly string[] }
> = {
  Charities: {
    accent: '#ebc969',
    sends: [
      'Verified Q3 pantry counts to Foundations',
      'Approved bills & 990s to Board',
      'Open shifts to Volunteers & CSR',
    ],
    receives: [
      'Live Plaid & QuickBooks balances',
      'Signed board resolutions',
      '1:1 Corporate matching payouts',
    ],
  },
  Board: {
    accent: '#6ee7b7',
    sends: ['Formal committee resolutions & budget approvals', 'Form 990 Part IX sign-offs'],
    receives: ['Real-time operating runway ($218.4K)', 'Append-only audit trail (RLS locked)'],
  },
  Foundations: {
    accent: '#c084fc',
    sends: ['Tranche releases & renewal decisions', 'Clause §3 compliance feedback'],
    receives: [
      'Live grantee milestone pace (142 hh/wk)',
      '19 source-linked ledger & intake citations',
    ],
  },
  Corporate: {
    accent: '#fb923c',
    sends: ['1:1 employee matching funds (0% fee)', '15-person Saturday volunteer crews'],
    receives: ['Automated CA AB 488 & IRS Pub 78 vetting', 'Citation-backed Q4 ESG impact packets'],
  },
  'Donors & Volunteers': {
    accent: '#7dd3fc',
    sends: ['Gifts & employer match triggers', 'QR shift check-ins & verified VTO hours'],
    receives: ['Instant 501(c)(3) tax receipts', 'Live Apple Wallet pass & iMessage updates'],
  },
  Beneficiaries: {
    accent: '#5eead4',
    sends: ['Pantry pickup preferences & private docs', 'Easy 1-text reschedules via iMessage'],
    receives: [
      'Private Apple Wallet Bay A express pass',
      'Approved utility credits & Reading Lab slots',
    ],
  },
};

export function EcosystemPillarModal({
  kind,
  onClose,
}: {
  kind: PillarModalKind;
  onClose: () => void;
}): JSX.Element {
  const [activeNode, setActiveNode] = useState<string>('Charities');
  const roleFlow = ROLE_GRAPH_FLOWS[activeNode] ?? ROLE_GRAPH_FLOWS.Charities;

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Ecosystem detail overview"
      data-testid={`pillar-modal-${kind}`}
      onClick={onClose}
    >
      <div className={styles.modalPanel} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className={styles.sectionKicker}>
              {kind === 'ownership'
                ? 'Data Sovereignty'
                : kind === 'roles'
                  ? 'Live Connection Graph'
                  : 'Living Community Model'}
            </div>
            <h3 className={shellStyles.mlSerif} style={{ margin: '4px 0 0', fontSize: 26 }}>
              {kind === 'ownership'
                ? 'Your organization owns every row, receipt, and file'
                : kind === 'roles'
                  ? 'Click any role to trace how live records connect'
                  : 'A new way to build community around one mission'}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close detail modal"
            onClick={onClose}
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#f8f7f4',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {kind === 'ownership' ? (
          <div className={styles.modalGrid}>
            {[
              [
                'Raw Vendor Preservation',
                'Original Plaid, QuickBooks, Givebutter, and Drive files stay untouched and downloadable anytime.',
                '#6ee7b7',
              ],
              [
                'Strict Row-Level Security',
                'Household and beneficiary records stay strictly private to assigned caseworkers, never exposed to donors or funders.',
                '#5eead4',
              ],
              [
                'Zero Public AI Training',
                'Your donor lists, grant narratives, and case notes are never used to train external foundation models.',
                '#ebc969',
              ],
              [
                'Append-Only Audit Trail',
                'Database policies block UPDATE and DELETE on audit_logs so board and funder history stays provable.',
                '#c084fc',
              ],
            ].map(([title, body, accent]) => (
              <div key={title} className={styles.modalItem}>
                <span style={{ fontWeight: 800, fontSize: 14, color: accent }}>{title}</span>
                <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'rgba(244,244,245,0.78)' }}>
                  {body}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {kind === 'roles' ? (
          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {Object.keys(ROLE_GRAPH_FLOWS).map((role) => {
                const selected = role === activeNode;
                const accent = ROLE_GRAPH_FLOWS[role].accent;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setActiveNode(role)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 999,
                      border: `1px solid ${selected ? accent : 'rgba(255,255,255,0.16)'}`,
                      background: selected ? `${accent}22` : 'rgba(255,255,255,0.04)',
                      color: selected ? '#ffffff' : 'rgba(244,244,245,0.75)',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {role}
                  </button>
                );
              })}
            </div>

            <div className={styles.modalGrid} style={{ marginTop: 0 }}>
              <div className={styles.modalItem}>
                <span style={{ fontSize: 12, fontWeight: 800, color: roleFlow.accent }}>
                  Shares with the network
                </span>
                {roleFlow.sends.map((line) => (
                  <span key={line} style={{ fontSize: 13, color: 'rgba(244,244,245,0.84)' }}>
                    • {line}
                  </span>
                ))}
              </div>
              <div className={styles.modalItem}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#ebc969' }}>
                  Receives automatically
                </span>
                {roleFlow.receives.map((line) => (
                  <span key={line} style={{ fontSize: 13, color: 'rgba(244,244,245,0.84)' }}>
                    • {line}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {kind === 'community' ? (
          <div className={styles.modalGrid}>
            {[
              [
                '1. Mission at the Center',
                'Instead of siloed CRMs and spreadsheets, the nonprofit’s live verified impact becomes the shared hub.',
                '#5eead4',
              ],
              [
                '2. Zero-Friction Participation',
                'Volunteers, donors, and neighbors join free in seconds via iMessage and Apple Wallet passes.',
                '#7dd3fc',
              ],
              [
                '3. Verified Trust Unlocks Capital',
                'Foundations and Corporate CSR partners see real citation-backed outcomes and match gifts with 0% platform cut.',
                '#c084fc',
              ],
              [
                '4. Compounding Local Relationships',
                'Every Saturday shift, receipt, and pantry pickup strengthens long-term community support around your org.',
                '#ebc969',
              ],
            ].map(([title, body, accent]) => (
              <div key={title} className={styles.modalItem}>
                <span style={{ fontWeight: 800, fontSize: 14, color: accent }}>{title}</span>
                <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'rgba(244,244,245,0.78)' }}>
                  {body}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
