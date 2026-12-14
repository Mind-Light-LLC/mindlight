import React, { useState } from 'react';
import { ArrowUpRight, Check, Database } from 'lucide-react';
import type { StakeholderCardDefinition } from '@api';
import { Modal } from '@components/ui/Modal';
import {
  openPhilActionReview,
  openPhilCitation,
  openPhilCsvMapper,
  openVolunteerWaiver,
} from '@features/phil';
import { V8Pill, V8Table } from '@features/widgets';
import {
  runCsvStorePreview,
  type ShowcaseCardMetric,
  type ShowcaseRoleProfile,
  type ShowcaseRoleTab,
} from './stakeholderShowcaseData';
import styles from './stakeholderShowcase.module.css';

export interface ShowcaseCardPopupModalProps {
  card: StakeholderCardDefinition | null;
  metric: ShowcaseCardMetric | null;
  roleTab: ShowcaseRoleTab;
  approved: boolean;
  onApprove: (cardKey: string) => void;
  onAskPhil: (cardTitle: string) => void;
  onClose: () => void;
}

export function ShowcaseCardPopupModal({
  card,
  metric,
  roleTab,
  approved,
  onApprove,
  onAskPhil,
  onClose,
}: ShowcaseCardPopupModalProps): JSX.Element | null {
  if (!card || !metric) return null;
  const isVolunteerCard = card.key === 'shift-holds' || card.key === 'my-hours';

  return (
    <Modal isOpen onClose={onClose} size="lg" aria-label={card.title} className={styles.modalScope}>
      <Modal.Header title={card.title} subtitle={card.source} onClose={onClose} />
      <Modal.Body>
        <div className={styles.railGroup} style={{ gap: 12 }} data-testid="showcase-card-popup">
          <div className={styles.rowBetween}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{metric.summary}</span>
            <V8Pill tone={approved || metric.pillTone === 'ok' ? 'ok' : 'warn'}>
              {approved ? 'Verified in Record' : metric.pill}
            </V8Pill>
          </div>

          <V8Table tpl="1.4fr 1fr auto" head={metric.workbenchCols} rows={metric.workbenchRows} />

          <div className={styles.lineagePanel} data-testid="showcase-phil-staged-preview">
            <div className={styles.rowBetween}>
              <strong>Phil Phase 2 · {metric.stagedAction.title}</strong>
              <button
                type="button"
                className={styles.cardProvenanceBtn}
                onClick={() =>
                  openPhilCitation(
                    metric.citationToken,
                    metric.citationTable,
                    metric.citationFields,
                    metric.stagedAction.recordUpdatedAtIso,
                  )
                }
              >
                Cite [{metric.citationToken}]
              </button>
            </div>
            <div>
              <span>{metric.stagedAction.beforeDiff[0]?.value}</span>
              {' -> '}
              <strong>{metric.stagedAction.afterDiff[0]?.value}</strong>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                onClick={() =>
                  openPhilActionReview({
                    envelope: metric.stagedAction,
                    auditNote: `Scoped to ${roleTab.label} via ${card.lineage.rlsRule}.`,
                    undoSummary: `${metric.stagedAction.title} recorded`,
                    onConfirm: () => onApprove(card.key),
                  })
                }
              >
                {approved ? <Check size={13} aria-hidden="true" /> : null}
                <span>{approved ? 'Reviewed in Phil' : 'Review Staged Action in Phil'}</span>
              </button>
              {isVolunteerCard ? (
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() =>
                    openVolunteerWaiver({
                      shiftId: 'sat-pantry-15',
                      orgName: 'Oak Street Community Services',
                    })
                  }
                >
                  Open Volunteer Waiver
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.lineagePanel} data-testid="showcase-backend-lineage">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
              <Database size={13} aria-hidden="true" />
              <span>Live Backend Translation (@api -&gt; Edge -&gt; Postgres + RLS)</span>
            </div>
            <div>
              <strong>@api barrel:</strong> <code>{card.lineage.apiBarrel}</code>
              {' · '}
              <strong>Edge Function:</strong>{' '}
              <code>{card.lineage.edgeFunction ?? 'PostgREST direct (JWT scoped)'}</code>
            </div>
            <div>
              <strong>Postgres tables:</strong> <code>{card.lineage.tables.join(', ')}</code>
            </div>
            <div>
              <strong>RLS rule:</strong> {card.lineage.rlsRule}
            </div>
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer align="between">
        <button
          type="button"
          className={styles.actionBtn}
          onClick={() => {
            onClose();
            onAskPhil(card.title);
          }}
        >
          Ask Phil about this card
        </button>
        <a
          href={roleTab.signupHref}
          className={styles.roleCtaLink}
          data-testid="popup-start-as-role"
        >
          <span>{roleTab.ctaLabel}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </Modal.Footer>
    </Modal>
  );
}

export interface ShowcaseGenesisModalProps {
  isOpen: boolean;
  profile: ShowcaseRoleProfile;
  onClose: () => void;
  onAddWorkspace: (label: string, mode: 'describe' | 'csv') => void;
}

export function ShowcaseGenesisModal({
  isOpen,
  profile,
  onClose,
  onAddWorkspace,
}: ShowcaseGenesisModalProps): JSX.Element | null {
  const [mode, setMode] = useState<'describe' | 'csv'>('describe');
  const [label, setLabel] = useState('Q4 Outcome & Reserve Tracker');
  const [csvText, setCsvText] = useState(profile.sampleCsv);
  if (!isOpen) return null;

  const inferred = runCsvStorePreview(csvText);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      aria-label="New workspace"
      className={styles.modalScope}
    >
      <Modal.Header
        title="New workspace"
        subtitle="Describe what you track or preview a typed CSV Store before persisting."
        onClose={onClose}
      />
      <Modal.Body>
        <div className={styles.railGroup} style={{ gap: 10 }} data-testid="showcase-genesis-sheet">
          <div role="tablist" aria-label="New workspace mode" style={{ display: 'flex', gap: 8 }}>
            {(['describe', 'csv'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={mode === tabKey}
                className={styles.actionBtn}
                onClick={() => setMode(tabKey)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setMode(tabKey === 'describe' ? 'csv' : 'describe');
                  }
                }}
              >
                {tabKey === 'describe' ? 'Describe' : 'CSV Store'}
              </button>
            ))}
          </div>

          {mode === 'describe' ? (
            <label className={styles.railGroup} style={{ gap: 6, fontSize: 12.5, fontWeight: 700 }}>
              <span>Workspace name &amp; card prompt</span>
              <input
                aria-label="Workspace name"
                className={styles.fieldInput}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
          ) : (
            <div className={styles.railGroup} style={{ gap: 8 }}>
              <label className={styles.railGroup} style={{ gap: 4, fontSize: 12, fontWeight: 700 }}>
                <span>Paste CSV rows (live @api inferCsvStore schema preview)</span>
                <textarea
                  aria-label="CSV store input"
                  rows={4}
                  className={styles.fieldInput}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              </label>
              <div className={styles.lineagePanel} data-testid="genesis-csv-inference">
                <strong>
                  Inferred {inferred.columns.length} columns · {inferred.rows.length} sanitized rows
                </strong>
                <div>{inferred.columns.map((c) => `${c.label} (${c.type})`).join(' · ')}</div>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() =>
                    openPhilCsvMapper({
                      fileName: `${profile.kind}_import.csv`,
                      domain: profile.csvDomain,
                      csvText,
                      onConfirm: () => {
                        onAddWorkspace('Imported CSV Store', 'csv');
                        onClose();
                      },
                    })
                  }
                >
                  Map Columns with Phil
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" className={styles.actionBtn} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
          onClick={() => {
            onAddWorkspace(mode === 'csv' ? 'Imported CSV Store' : label, mode);
            onClose();
          }}
        >
          Add workspace
        </button>
      </Modal.Footer>
    </Modal>
  );
}
