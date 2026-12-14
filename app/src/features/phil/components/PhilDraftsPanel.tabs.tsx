import React from 'react';
import { ShieldCheck } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import styles from './PhilWorkspaceDraftsPanel.module.css';

export interface PhilLoiParagraph {
  id: string;
  text: string;
  sourceLabel: string;
  editedByUser: boolean;
}
export interface PhilApplicationSection {
  id: string;
  title: string;
  status: 'ready' | 'needs' | 'missing';
  content: string;
}
export interface PhilMappingRow {
  id: string;
  sourceField: string;
  sample: string;
  targetField: string;
  status: 'matched' | 'review' | 'chosen' | 'skipped';
  confidence: number;
}

const LOI_RAW = [
  'p1|Pacific Harbor Community Trust respectfully requests $75,000 in unrestricted operating support to expand Youth Mobility across Long Beach and Wilmington.|From Programs · Youth Mobility',
  'p2|In FY25, Youth Mobility served 340 young adults ages 16 to 24, with 78% completing paid maritime and logistics placements.|From Programs · FY25 Outcomes',
  'p3|Our audited FY25 operating budget is $1,840,000 with 84% directed to program delivery.|From Finances · FY25 Audit',
];
export const DEFAULT_LOI_PARAGRAPHS: PhilLoiParagraph[] = LOI_RAW.map((row) => {
  const [id, text, sourceLabel] = row.split('|');
  return { id, text, sourceLabel, editedByUser: false };
});

const APP_RAW = [
  's1|1. Organization mission and history|ready|Grounded in your verified 501(c)(3) record and Long Beach service history.',
  's2|2. Target population and geography|ready|340 youth ages 16-24 across Long Beach and Wilmington.',
  's3|3. Leveraged match and co-funding|needs|Requires confirmation of $25,000 committed match from Finance.',
];
export const DEFAULT_APP_SECTIONS: PhilApplicationSection[] = APP_RAW.map((row) => {
  const [id, title, status, content] = row.split('|');
  return { id, title, status: status as 'ready' | 'needs', content };
});

const MAP_RAW = [
  'm1|participant_age_group|18-24|Participant age band|matched|98',
  'm2|enrollment_status|Active|Enrollment status|matched|96',
  'm3|stipend_paid_usd|$1,200.00|Internship stipend|review|64',
  "m4|case_notes_raw|Met with advisor...|Don't sync|skipped|99",
];
export const DEFAULT_MAPPING_ROWS: PhilMappingRow[] = MAP_RAW.map((row) => {
  const [id, sourceField, sample, targetField, status, confidence] = row.split('|');
  return {
    id,
    sourceField,
    sample,
    targetField,
    status: status as PhilMappingRow['status'],
    confidence: Number(confidence),
  };
});

const MAPPING_OPTIONS =
  "Participant age band|Enrollment status|Enrolled on|Service area ZIP|Outcome type|Starting hourly wage|Internship stipend|Don't sync".split(
    '|',
  );
export const MUTED_STYLE: React.CSSProperties = {
  fontSize: '12px',
  color: 'var(--ml-color-text-muted)',
};

export interface AppTabProps {
  funderTitle: string;
  programTitle: string;
  appSections: PhilApplicationSection[];
  setAppSections: React.Dispatch<React.SetStateAction<PhilApplicationSection[]>>;
}

export function PhilDraftApplicationTab(p: AppTabProps) {
  const readyCount = p.appSections.filter((s) => s.status === 'ready').length;
  return (
    <>
      <div className={styles.body} data-testid="phil-draft-body-application">
        <div className={styles.rowBetween}>
          <span>{p.funderTitle}</span>
          <span className={styles.pill} data-testid="phil-draft-app-progress">
            {readyCount} of {p.appSections.length} sections ready
          </span>
        </div>
        <h2 className={styles.docTitle}>{p.programTitle} Application</h2>
        {p.appSections.map((sec) => (
          <div key={sec.id} className={styles.card}>
            <div className={styles.rowBetween}>
              <strong>{sec.title}</strong>
              <span className={styles.pill}>{sec.status === 'ready' ? 'Ready' : 'Needs you'}</span>
            </div>
            <p style={{ margin: 0, ...MUTED_STYLE }}>{sec.content}</p>
            {sec.status !== 'ready' ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                data-testid="phil-draft-app-ask-priya"
                onClick={() =>
                  p.setAppSections((prev) =>
                    prev.map((item) => (item.id === sec.id ? { ...item, status: 'ready' } : item)),
                  )
                }
              >
                Confirm with Priya Nair ($25,000 match)
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <div className={styles.footer}>
        <span style={MUTED_STYLE}>
          {readyCount === p.appSections.length
            ? 'All sections verified'
            : 'Resolve open sections to unlock submission'}
        </span>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="phil-draft-app-submit"
          disabled={readyCount < p.appSections.length}
        >
          Submit application
        </button>
      </div>
    </>
  );
}

export interface ApprovalTabProps {
  orgName: string;
  emailState: 'waiting' | 'approved' | 'sent';
  setEmailState: React.Dispatch<React.SetStateAction<'waiting' | 'approved' | 'sent'>>;
  emailBody: string;
  setEmailBody: React.Dispatch<React.SetStateAction<string>>;
}

export function PhilDraftApprovalTab(p: ApprovalTabProps) {
  const statusLabel =
    p.emailState === 'waiting'
      ? 'Waiting on Marcus'
      : p.emailState === 'approved'
        ? 'Approved'
        : 'Sent';
  return (
    <>
      <div className={styles.body} data-testid="phil-draft-body-approval">
        <div className={styles.card} data-testid="phil-draft-approver-card">
          <div className={styles.rowBetween}>
            <strong>
              <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Marcus Chen · Executive Director · Approver
            </strong>
            <span className={styles.pill} data-testid="phil-draft-approval-state">
              {statusLabel}
            </span>
          </div>
          <p style={{ margin: 0, ...MUTED_STYLE }}>
            Workspace rule: external funder emails and grant submissions require an Approver before
            Phil can send them.
          </p>
        </div>
        <div className={styles.card}>
          <div className={styles.rowBetween} style={{ fontSize: 12 }}>
            <span>To: grants@weingartfnd.org</span>
            <span>Subject: LOI: {p.orgName}</span>
            <span>Attachment: LOI_Draft_1.pdf</span>
          </div>
          <textarea
            rows={5}
            aria-label="Outbound email body"
            className={styles.paraTextarea}
            value={p.emailBody}
            onChange={(e) => p.setEmailBody(e.target.value)}
          />
        </div>
      </div>
      <div className={styles.footer}>
        {p.emailState === 'waiting' ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            data-testid="phil-draft-record-approval"
            onClick={() => p.setEmailState('approved')}
          >
            Record Marcus approval
          </button>
        ) : (
          <span style={MUTED_STYLE}>
            {p.emailState === 'approved' ? 'Approved by Marcus Chen' : 'Sent with receipt'}
          </span>
        )}
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="phil-draft-send-email"
          disabled={p.emailState !== 'approved'}
          onClick={() => p.setEmailState('sent')}
        >
          {p.emailState === 'sent' ? 'Sent' : 'Approve and send'}
        </button>
      </div>
    </>
  );
}

export interface MappingTabProps {
  mappingRows: PhilMappingRow[];
  setMappingRows: React.Dispatch<React.SetStateAction<PhilMappingRow[]>>;
  mappingSynced: boolean;
  setMappingSynced: React.Dispatch<React.SetStateAction<boolean>>;
}

export function PhilDraftMappingTab(p: MappingTabProps) {
  const unresolvedCount = p.mappingRows.filter((r) => r.status === 'review').length;
  return (
    <>
      <div className={styles.body} data-testid="phil-draft-body-mapping">
        <div className={styles.rowBetween}>
          <span>Apricot Case Management · 412 rows</span>
          <span className={styles.pill}>Connected, read only</span>
        </div>
        <h2 className={styles.docTitle}>Live Field Mapping</h2>
        <div className={styles.noticeBanner}>
          <span>
            AI-proposed mapping, needs your review. Phil will not sync until every Review row is
            confirmed.
          </span>
        </div>
        <div data-testid="phil-draft-mapping-table" style={{ display: 'grid', gap: 8 }}>
          {p.mappingRows.map((row) => (
            <div key={row.id} className={styles.card}>
              <div className={styles.rowBetween}>
                <div>
                  <strong>{row.sourceField}</strong>{' '}
                  <span style={MUTED_STYLE}>e.g. {row.sample}</span>
                </div>
                <span className={styles.pill} data-testid={`phil-draft-map-status-${row.id}`}>
                  {row.status === 'review'
                    ? `Review · ${row.confidence}%`
                    : row.status === 'chosen'
                      ? 'You chose'
                      : row.status === 'skipped'
                        ? 'Left out'
                        : `Matched · ${row.confidence}%`}
                </span>
              </div>
              <CustomSelect
                aria-label={`Map ${row.sourceField}`}
                data-testid={`phil-draft-map-select-${row.id}`}
                value={row.targetField}
                onChange={(e) => {
                  const val = e.target.value;
                  p.setMappingRows((prev) =>
                    prev.map((r) =>
                      r.id === row.id
                        ? {
                            ...r,
                            targetField: val,
                            status: val === "Don't sync" ? 'skipped' : 'chosen',
                          }
                        : r,
                    ),
                  );
                }}
              >
                {MAPPING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </CustomSelect>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.footer}>
        <span style={MUTED_STYLE}>
          {p.mappingSynced
            ? 'Synced 412 participant records'
            : unresolvedCount > 0
              ? `${unresolvedCount} field needs your review`
              : 'All fields reviewed'}
        </span>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="phil-draft-mapping-confirm"
          disabled={unresolvedCount > 0 || p.mappingSynced}
          onClick={() => p.setMappingSynced(true)}
        >
          {p.mappingSynced ? 'Synced' : 'Confirm and sync'}
        </button>
      </div>
    </>
  );
}
