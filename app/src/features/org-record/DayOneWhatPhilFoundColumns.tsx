import { useState } from 'react';
import styles from './orgRecord.module.css';
import type {
  OrgRecordFinancialsSnapshot,
  OrgRecordGrantMatchItem,
  OrgRecordProgramItem,
} from './types';

export interface DayOneWhatPhilFoundColumnsProps {
  ein: string;
  websiteDomain: string;
  programs: OrgRecordProgramItem[];
  financials: OrgRecordFinancialsSnapshot;
  grants: OrgRecordGrantMatchItem[];
  quickbooksConnected: boolean;
  submittableConnected: boolean;
  editingRecord: boolean;
  onAddProgram: (program: OrgRecordProgramItem) => void;
  onStartWritingGrant: (grant: OrgRecordGrantMatchItem) => void;
}

export function DayOneWhatPhilFoundColumns({
  ein,
  websiteDomain,
  programs,
  financials,
  grants,
  quickbooksConnected,
  submittableConnected,
  editingRecord,
  onAddProgram,
  onStartWritingGrant,
}: DayOneWhatPhilFoundColumnsProps) {
  const [addingProgram, setAddingProgram] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');

  const showAddForm = addingProgram || editingRecord || programs.length === 0;

  const handleSaveProgram = (): void => {
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) return;
    onAddProgram({
      id: `prog-custom-${Date.now()}`,
      title: cleanTitle,
      description: draftDesc.trim() || 'Added directly to your organization record.',
    });
    setDraftTitle('');
    setDraftDesc('');
    setAddingProgram(false);
  };

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-3 gap-4 ${styles.threeColGrid}`}>
      {/* Column 1: Your programs */}
      <article className={styles.columnCard} data-testid="org-record-programs">
        <div className={styles.cardTop}>
          <div className={styles.cardHeaderRow}>
            <div>
              <h2 className={styles.cardTitle}>Your programs</h2>
              <p className={styles.cardSubtitle}>{programs.length} active · from your website</p>
            </div>
            <button
              type="button"
              className={styles.inlineActionBtn}
              onClick={() => setAddingProgram((prev) => !prev)}
            >
              {addingProgram ? 'Cancel' : '+ Add program'}
            </button>
          </div>

          {programs.length > 0 ? (
            <ol className={styles.programList}>
              {programs.map((prog, index) => (
                <li key={prog.id} className={styles.programItem}>
                  <span className={styles.programIndex}>{index + 1}</span>
                  <div>
                    <p className={styles.programTitle}>{prog.title}</p>
                    <p className={styles.programDesc}>{prog.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.cardSubtitle}>
              No programs listed yet. Add your first program below so Phil can match grants to it.
            </p>
          )}

          {showAddForm ? (
            <div className={styles.inlineForm} data-testid="add-program-form">
              <input
                type="text"
                className={styles.inlineInput}
                placeholder="Program name"
                aria-label="Program name"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
              <input
                type="text"
                className={styles.inlineInput}
                placeholder="Short program summary"
                aria-label="Short program summary"
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
              />
              <button type="button" className={styles.inlineActionBtn} onClick={handleSaveProgram}>
                Save program
              </button>
            </div>
          ) : null}
        </div>

        <div className={styles.provenancePill} data-testid="programs-provenance-pill">
          <span aria-hidden="true">🌐</span>
          <span>{websiteDomain}</span>
        </div>
      </article>

      {/* Column 2: FY2024 at a glance */}
      <article className={styles.columnCard} data-testid="org-record-money">
        <div className={styles.cardTop}>
          <div>
            <h2 className={styles.cardTitle}>FY{financials.taxYear} at a glance</h2>
            <p className={styles.cardSubtitle}>IRS Form 990 · filed {financials.filingDateLabel}</p>
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statBox}>
              <p className={styles.statLabel}>REVENUE</p>
              <p className={styles.statValue}>{financials.revenueLabel}</p>
              <p className={styles.statSub}>{financials.revenueDeltaLabel}</p>
            </div>
            <div className={styles.statBox}>
              <p className={styles.statLabel}>EXPENSES</p>
              <p className={styles.statValue}>{financials.expensesLabel}</p>
              <p className={styles.statSub}>{financials.netSurplusLabel}</p>
            </div>
          </div>

          <div className={styles.barSection} data-testid="functional-expense-breakdown">
            <p className={styles.statLabel}>WHERE EVERY DOLLAR GOES</p>
            <div
              className={styles.barTrack}
              role="img"
              aria-label={`Functional expenses: Programs ${financials.programPct}%, Management ${financials.managementPct}%, Fundraising ${financials.fundraisingPct}%`}
            >
              <div
                className={styles.barPrograms}
                style={{ width: `${financials.programPct}%` }}
                data-testid="expense-bar-programs"
              />
              <div
                className={styles.barManagement}
                style={{ width: `${financials.managementPct}%` }}
                data-testid="expense-bar-management"
              />
              <div
                className={styles.barFundraising}
                style={{ width: `${financials.fundraisingPct}%` }}
                data-testid="expense-bar-fundraising"
              />
            </div>
            <div className={styles.barLegend}>
              <span>Programs {financials.programPct}%</span>
              <span>Management {financials.managementPct}%</span>
              <span>Fundraising {financials.fundraisingPct}%</span>
            </div>
            <p className={styles.centsCallout}>
              {financials.programPct} cents of every dollar goes to programs.
            </p>
          </div>

          {quickbooksConnected ? (
            <p className={styles.liveCallout} data-testid="quickbooks-live-callout">
              ● Live from QuickBooks: FY2025 so far, $1.04M in, $0.97M out
            </p>
          ) : null}
        </div>

        <div className={styles.provenancePill} data-testid="financials-provenance-pill">
          <span aria-hidden="true">📄</span>
          <span>
            Form 990 · FY{financials.taxYear} · EIN {ein}
          </span>
        </div>
      </article>

      {/* Column 3: <N> open grants that fit */}
      <article className={styles.columnCard} data-testid="org-record-grants">
        <div className={styles.cardTop}>
          <div>
            <h2 className={styles.cardTitle}>{grants.length} open grants that fit</h2>
            <p className={styles.cardSubtitle}>$15,000 to $75,000 · matched to your programs</p>
          </div>

          <div className={styles.grantList}>
            {grants.map((grant) => (
              <div
                key={grant.id}
                className={styles.grantCard}
                data-testid={`grant-match-${grant.id}`}
              >
                <p className={styles.grantFunder}>{grant.funderName}</p>
                <p className={styles.grantMeta}>
                  {grant.amount} · {grant.dueDate}
                </p>
                <div className={styles.grantFooterRow}>
                  <span className={styles.fitPill}>Fits {grant.fitProgram}</span>
                  <button
                    type="button"
                    className={styles.startWritingBtn}
                    onClick={() => onStartWritingGrant(grant)}
                  >
                    Start writing →
                  </button>
                </div>
              </div>
            ))}
          </div>

          {submittableConnected ? (
            <p className={styles.liveCallout} data-testid="submittable-live-callout">
              ● From Submittable: 23 past applications, 9 awarded
            </p>
          ) : null}
        </div>

        <div className={styles.provenancePill} data-testid="grants-provenance-pill">
          <span aria-hidden="true">🌐</span>
          <span>{grants.length} funder pages</span>
        </div>
      </article>
    </div>
  );
}
