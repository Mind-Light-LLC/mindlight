import React, { useEffect, useState } from 'react';
import { Check, ClipboardList, Database, FileText, Mail, X } from 'lucide-react';
import type { PhilGrantDraftLaunchDetail } from './PhilGrantDecisionCard';
import {
  DEFAULT_APP_SECTIONS,
  DEFAULT_LOI_PARAGRAPHS,
  DEFAULT_MAPPING_ROWS,
  MUTED_STYLE,
  PhilDraftApplicationTab,
  PhilDraftApprovalTab,
  PhilDraftMappingTab,
  type PhilApplicationSection,
  type PhilLoiParagraph,
  type PhilMappingRow,
} from './PhilDraftsPanel.tabs';
import styles from './PhilWorkspaceDraftsPanel.module.css';

export type PhilDraftTabId = 'loi' | 'application' | 'approval' | 'mapping';

const TABS = [
  { id: 'loi', label: 'Letter of inquiry', Icon: FileText },
  { id: 'application', label: 'Application', Icon: ClipboardList },
  { id: 'approval', label: 'Email', Icon: Mail },
  { id: 'mapping', label: 'Data mapping', Icon: Database },
] as const;

interface LoiTabProps {
  funderTitle: string;
  programTitle: string;
  orgName: string;
  isStreamingDraft: boolean;
  loiConfirmed: boolean;
  setLoiConfirmed: (v: boolean) => void;
  paragraphs: PhilLoiParagraph[];
  setParagraphs: React.Dispatch<React.SetStateAction<PhilLoiParagraph[]>>;
  onPrepareEmail: () => void;
}

function PhilDraftLoiTab(p: LoiTabProps) {
  const anyEdited = p.paragraphs.some((item) => item.editedByUser);
  return (
    <>
      <div className={styles.body} data-testid="phil-draft-body-loi">
        <div className={styles.rowBetween}>
          <span>
            {p.funderTitle} · {p.programTitle}
          </span>
          <span className={styles.pill}>Draft 1</span>
        </div>
        <h2 className={styles.docTitle}>Letter of Inquiry: Youth Mobility Expansion</h2>
        <div className={styles.card}>
          <div className={styles.rowBetween} style={{ fontSize: 12 }}>
            <span>To: {p.funderTitle}</span>
            <span>From: {p.orgName}</span>
            <span>Request: $75,000 · 12 months</span>
          </div>
        </div>
        {p.isStreamingDraft ? (
          <div className={styles.noticeBanner} data-testid="phil-draft-live-streaming-banner">
            <span>
              Phil is drafting. Edit anything already written. Phil won&apos;t overwrite your
              changes.
            </span>
          </div>
        ) : null}
        {!p.loiConfirmed ? (
          <div className={styles.noticeBanner} data-testid="phil-draft-loi-unconfirmed">
            <span>Needs you: confirm FY25 placement rate (78%) before sending.</span>
            <button
              type="button"
              className={styles.secondaryBtn}
              data-testid="phil-draft-loi-confirm-btn"
              onClick={() => p.setLoiConfirmed(true)}
            >
              Mark confirmed
            </button>
          </div>
        ) : null}
        {p.paragraphs.map((para) => (
          <div key={para.id} className={styles.card}>
            <textarea
              rows={3}
              aria-label={`Paragraph ${para.id}`}
              data-testid={`phil-draft-para-${para.id}`}
              className={styles.paraTextarea}
              value={para.text}
              onChange={(e) =>
                p.setParagraphs((prev) =>
                  prev.map((item) =>
                    item.id === para.id
                      ? { ...item, text: e.target.value, editedByUser: true }
                      : item,
                  ),
                )
              }
            />
            <div className={styles.rowBetween} style={MUTED_STYLE}>
              <span>{para.sourceLabel}</span>
              {para.editedByUser ? (
                <span className={styles.pill} data-testid={`phil-draft-edited-badge-${para.id}`}>
                  Edited by you
                </span>
              ) : null}
            </div>
          </div>
        ))}
        {anyEdited && !p.isStreamingDraft ? (
          <div className={styles.noticeBanner} data-testid="phil-draft-kept-edit-note">
            <Check size={14} aria-hidden />
            <span>I kept your edit while I wrote the rest, and changed nothing you touched.</span>
          </div>
        ) : null}
      </div>
      <div className={styles.footer}>
        <span style={MUTED_STYLE}>Grounded in 3 workspace sources</span>
        <button
          type="button"
          className={styles.primaryBtn}
          data-testid="phil-draft-prepare-email"
          onClick={p.onPrepareEmail}
        >
          Prepare email for approval
        </button>
      </div>
    </>
  );
}

export interface PhilWorkspaceDraftsPanelProps {
  orgName?: string | null;
  initialOpen?: boolean;
  initialTab?: PhilDraftTabId;
  isStreamingDraft?: boolean;
}

export function PhilWorkspaceDraftsPanel({
  orgName = 'Pacific Harbor Community Trust',
  initialOpen = false,
  initialTab = 'loi',
  isStreamingDraft = false,
}: PhilWorkspaceDraftsPanelProps) {
  const [open, setOpen] = useState(initialOpen);
  const [activeTab, setActiveTab] = useState<PhilDraftTabId>(initialTab);
  const [funderTitle, setFunderTitle] = useState('Weingart Foundation');
  const [programTitle, setProgramTitle] = useState('Unrestricted Operating Support');
  const [loiConfirmed, setLoiConfirmed] = useState(false);
  const [paragraphs, setParagraphs] = useState<PhilLoiParagraph[]>(DEFAULT_LOI_PARAGRAPHS);
  const [appSections, setAppSections] = useState<PhilApplicationSection[]>(DEFAULT_APP_SECTIONS);
  const [emailState, setEmailState] = useState<'waiting' | 'approved' | 'sent'>('waiting');
  const [emailBody, setEmailBody] = useState(
    'Dear Weingart Foundation Program Team,\n\nPlease find attached our Letter of Inquiry for Youth Mobility operating support.\n\nWarm regards,\nPacific Harbor Community Trust',
  );
  const [mappingRows, setMappingRows] = useState<PhilMappingRow[]>(DEFAULT_MAPPING_ROWS);
  const [mappingSynced, setMappingSynced] = useState(false);

  useEffect(() => {
    const onOpenDraft = (event: Event) => {
      const d = (event as CustomEvent<PhilGrantDraftLaunchDetail>).detail;
      if (d?.card?.title) setFunderTitle(d.card.title);
      if (typeof d?.card?.data?.program === 'string' && d.card.data.program.trim()) {
        setProgramTitle(d.card.data.program.trim());
      }
      if (d?.kind) setActiveTab(d.kind);
      setOpen(true);
    };
    window.addEventListener('phil:open-draft-panel', onOpenDraft);
    return () => window.removeEventListener('phil:open-draft-panel', onOpenDraft);
  }, []);

  if (!open) return null;
  const resolvedOrg = orgName || 'Your Organization';

  return (
    <aside
      className={styles.panel}
      role="complementary"
      aria-label="Drafts and working documents"
      data-testid="phil-drafts-panel"
    >
      <div className={styles.header}>
        <div className={styles.rowBetween} role="tablist" aria-label="Open drafts">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              data-testid={`phil-draft-tab-${id}`}
              className={styles.tab}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={14} aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.secondaryBtn}
          aria-label="Close drafts panel"
          data-testid="phil-drafts-close"
          onClick={() => setOpen(false)}
        >
          <X size={15} aria-hidden />
        </button>
      </div>
      {activeTab === 'loi' && (
        <PhilDraftLoiTab
          funderTitle={funderTitle}
          programTitle={programTitle}
          orgName={resolvedOrg}
          isStreamingDraft={isStreamingDraft}
          loiConfirmed={loiConfirmed}
          setLoiConfirmed={setLoiConfirmed}
          paragraphs={paragraphs}
          setParagraphs={setParagraphs}
          onPrepareEmail={() => setActiveTab('approval')}
        />
      )}
      {activeTab === 'application' && (
        <PhilDraftApplicationTab
          funderTitle={funderTitle}
          programTitle={programTitle}
          appSections={appSections}
          setAppSections={setAppSections}
        />
      )}
      {activeTab === 'approval' && (
        <PhilDraftApprovalTab
          orgName={resolvedOrg}
          emailState={emailState}
          setEmailState={setEmailState}
          emailBody={emailBody}
          setEmailBody={setEmailBody}
        />
      )}
      {activeTab === 'mapping' && (
        <PhilDraftMappingTab
          mappingRows={mappingRows}
          setMappingRows={setMappingRows}
          mappingSynced={mappingSynced}
          setMappingSynced={setMappingSynced}
        />
      )}
    </aside>
  );
}
