import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Bot } from 'lucide-react';
import type { StakeholderRoomDefinition, WorkspaceStakeholderKind } from '@api';

interface LiveRoomAgentInfo {
  readonly agentName: string;
  readonly steps: readonly string[];
}

const ROOM_AGENTS: Readonly<Record<string, LiveRoomAgentInfo>> = {
  home: {
    agentName: 'Phil Ops Triage Agent',
    steps: [
      'Monitoring live balances, milestones, and staged approvals',
      'Checking upcoming compliance deadlines with source citations',
    ],
  },
  financials: {
    agentName: 'Phil Finance Coding Agent',
    steps: [
      'Reconciling Plaid bank lines against restricted grant clauses',
      'Staging vendor bills for Executive Director approval',
    ],
  },
  grants: {
    agentName: 'Phil Grant Writer Agent',
    steps: [
      'Linking verified ledger vouchers and intake counts to report drafts',
      'Watching upcoming NOFO and quarterly funder deadlines',
    ],
  },
  donors: {
    agentName: 'Phil Stewardship Agent',
    steps: [
      'Drafting 48-hour IRS Pub 1771 donation receipts',
      'Identifying unclaimed corporate 1:1 employer matches',
    ],
  },
  programs: {
    agentName: 'Phil Intake & Impact Agent',
    steps: [
      'Tallying QR check-ins while keeping confidential client rows isolated',
      'Rolling up zero-PII household counts for funder reports',
    ],
  },
  fiduciary: {
    agentName: 'Phil Treasury Posture Agent',
    steps: [
      'Verifying unrestricted cash runway against the 90-day board floor',
      'Checking ASC 958 restricted fund separation with zero commingling',
    ],
  },
  'audit-review': {
    agentName: 'Phil 990 & Audit Agent',
    steps: [
      'Monitoring Form 990 Part IX program vs. overhead split',
      'Verifying CA AB 488 and Schedule A public support standing',
    ],
  },
  packets: {
    agentName: 'Phil Committee Packet Agent',
    steps: [
      'Compiling Finance and Audit committee packets from live Plaid/QBO data',
      'Checking CPA PBC items and annual conflict-of-interest disclosures',
    ],
  },
  resolutions: {
    agentName: 'Phil Board Secretary Agent',
    steps: [
      'Verifying bylaws quorum thresholds for open board resolutions',
      'Sealing adopted minutes into the immutable fiduciary vault',
    ],
  },
  rfps: {
    agentName: 'Phil RFP Screening Agent',
    steps: [
      'Screening incoming LOIs against NTEE, geography, and AB 488 rules',
      'Tracking unallocated docket pools across program areas',
    ],
  },
  grantees: {
    agentName: 'Phil Grantee Sync Agent',
    steps: [
      'Syncing live zero-PII assertions from bilateral grantee rooms',
      'Flagging upcoming quarterly deliverables across active cohorts',
    ],
  },
  drawdowns: {
    agentName: 'Phil Clause & Drawdown Agent',
    steps: [
      'Auditing grantee drawdowns against grant agreement clauses',
      'Checking >10% budget line-item variance before tranche release',
    ],
  },
  'compliance-standing': {
    agentName: 'Phil Pub 78 & AB 488 Agent',
    steps: [
      'Running automated IRS Pub 78 and CA AB 488 standing sweeps',
      'Archiving pre-grant inquiry certificates to the immutable ledger',
    ],
  },
  'site-visits': {
    agentName: 'Phil Site Visit Pre-Brief Agent',
    steps: [
      'Preparing 1-page cited grantee pre-briefs ahead of field visits',
      'Syncing shared Q&A clarifications with grantee executive directors',
    ],
  },
  'citation-trail': {
    agentName: 'Phil Lineage Verification Agent',
    steps: [
      'Verifying cryptographic receipt chains from intake logs to reports',
      'Confirming zero-PII household redaction across funder views',
    ],
  },
  giving: {
    agentName: 'Phil Match Verification Agent',
    steps: [
      'Validating employee gift receipts against active 501(c)(3) status',
      'Grouping verified matches into Human-Only controller ACH batches',
    ],
  },
  volunteering: {
    agentName: 'Phil Volunteer Shift Agent',
    steps: [
      'Syncing group shift rosters, signed waivers, and Wallet QR passes',
      'Updating QR-verified VTO service transcripts automatically',
    ],
  },
  'impact-proof': {
    agentName: 'Phil ESG Impact Agent',
    steps: [
      'Aggregating zero-PII partner outcomes into cited quarterly ESG briefs',
      'Classifying disbursements across IRS NTEE cause areas',
    ],
  },
  vetting: {
    agentName: 'Phil Recipient Vetting Agent',
    steps: [
      'Sweeping IRS BMF, sanctions lists, and CA AB 488 registrations',
      'Holding payouts automatically on any delinquent state filing',
    ],
  },
  receipts: {
    agentName: 'Phil Tax Substantiation Agent',
    steps: [
      'Checking IRS Pub 1771 quid-pro-quo disclosures on every letter',
      'Assembling quarterly controller close packets and GL exports',
    ],
  },
  'tax-receipts': {
    agentName: 'Phil Personal Tax Receipt Agent',
    steps: [
      'Collecting 501(c)(3) receipts into your consolidated IRS year-end PDF',
      'Separating non-deductible DAF and employer-matched rows for CPA review',
    ],
  },
  pantry: {
    agentName: 'Phil Pantry Logistics Agent',
    steps: [
      'Holding your weekly Bay A pickup window with saved dietary preferences',
      'Keeping your Express Apple Wallet QR pass synced and private',
    ],
  },
  appointments: {
    agentName: 'Phil Care Coordination Agent',
    steps: [
      'Keeping confidential check-in reminders and multilingual swaps active',
      'Unlocking check-in day transit fare credit automatically',
    ],
  },
  documents: {
    agentName: 'Phil Privacy Vault Agent',
    steps: [
      'Reusing verified residency proofs so you never repeat intake',
      'Enforcing Human-Only consent before any document leaves your vault',
    ],
  },
};

export interface StakeholderRoomAgentStripProps {
  kind: WorkspaceStakeholderKind;
  activeRoom: StakeholderRoomDefinition;
  rooms: readonly StakeholderRoomDefinition[];
  onSelectRoom: (roomKey: string) => void;
}

export function StakeholderRoomAgentStrip({
  activeRoom,
  rooms,
  onSelectRoom,
}: StakeholderRoomAgentStripProps): React.ReactElement {
  const [stepIdx, setStepIdx] = useState(0);
  const currentAgent = ROOM_AGENTS[activeRoom.key] ?? ROOM_AGENTS.home;
  const siblingRoom =
    rooms.find((r) => r.key !== activeRoom.key && r.railGroup === 'primary') ??
    rooms.find((r) => r.key !== activeRoom.key) ??
    null;
  const siblingAgent = siblingRoom ? (ROOM_AGENTS[siblingRoom.key] ?? ROOM_AGENTS.home) : null;

  useEffect(() => {
    setStepIdx(0);
    if (currentAgent.steps.length <= 1) return undefined;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % currentAgent.steps.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [activeRoom.key, currentAgent]);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="stakeholder-room-agent-strip"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px 12px',
        padding: '8px 12px',
        borderRadius: 12,
        border: '1px solid var(--v8-border)',
        background: 'var(--v8-accent-soft)',
        color: 'var(--v8-ink)',
        fontSize: '0.76rem',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 280px' }}
      >
        <Bot size={15} aria-hidden="true" style={{ color: 'var(--v8-accent)', flexShrink: 0 }} />
        <span>
          <strong style={{ color: 'var(--v8-accent)' }}>{currentAgent.agentName}</strong>
          {' · '}
          {currentAgent.steps[stepIdx % currentAgent.steps.length]}
        </span>
      </div>

      {siblingRoom && siblingAgent ? (
        <button
          type="button"
          data-testid="stakeholder-sibling-agent-jump"
          onClick={() => onSelectRoom(siblingRoom.key)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 10px',
            borderRadius: 999,
            border: '1px solid var(--v8-border-strong)',
            background: 'var(--v8-card-bg)',
            color: 'var(--v8-ink)',
            font: 'inherit',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>
            Also running in {siblingRoom.label}: {siblingAgent.agentName}
          </span>
          <ArrowUpRight size={12} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
