import React, { useMemo } from 'react';
import type { EligibilityDecision, DecisionStatus, DecisionMethod } from '@api';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  SECTION_STATUS_COLORS,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
  URGENT,
  URGENT_BORDER,
  URGENT_SOFT,
  grantsGlass,
} from '../../grantWorkspaceTokens';
import { CitationChip } from '../../../components/CitationChip';
import {
  readEligibilityTrail,
  type EligibilityCriterion,
  type EligibilityStatus,
  type EligibilityVerdict,
} from '../../../types/eligibilityTrail';
import MissingDataQuestions, { type MissingDataItem } from './MissingDataQuestions';

/**
 * Eligibility stage: the auditable view of why the tool judged an application
 * eligible or not. It normalizes the loosely-typed `eligibility_trail` jsonb
 * with `readEligibilityTrail`, then renders the overall verdict plus one row per
 * criterion (status pill, plain-language reason, and a CitationChip back to the
 * NOFO passage when one exists).
 *
 * Wave C layers a deterministic, auditable decision record on top. When
 * `decisions` are present they render with a `method` badge (deterministic vs
 * model vs human), and a MISSING-DATA QUESTIONS section lists the unresolved
 * criteria. The trail write, verdict, and parser are untouched; the trail is the
 * input.
 *
 * Honest framing: "unknown" / "needs_review" are first-class states, never
 * coerced to a confident answer. An application with no trail shows an honest
 * empty state, never a fabricated verdict. An un-cited row renders no chip. No
 * tier, billing, or partnership state is read. No em dashes, no emojis.
 */

export interface EligibilityPanelProps {
  /** The raw `eligibility_trail` jsonb from the application row (or null). */
  trail: unknown;
  /** Normalized deterministic decisions from `@api` (empty when none). */
  decisions?: EligibilityDecision[];
  /** Unresolved criteria surfaced in the missing-data section (empty when none). */
  missingData?: MissingDataItem[];
}

/** Semantic color trio for a criterion status pill. */
const STATUS_STYLE: Record<
  EligibilityStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  pass: {
    label: 'Met',
    color: SECTION_STATUS_COLORS.done,
    bg: SUCCESS_SOFT,
    border: SUCCESS_BORDER,
  },
  blocker: {
    label: 'Blocker',
    color: URGENT,
    bg: URGENT_SOFT,
    border: URGENT_BORDER,
  },
  unknown: {
    label: 'Unknown',
    color: T.muted,
    bg: 'rgba(26, 26, 23, 0.05)',
    border: T.borderSubtle,
  },
};

/** Decision-status pill styles (pass / fail / needs_review). */
const DECISION_STATUS_STYLE: Record<
  DecisionStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  pass: STATUS_STYLE.pass,
  fail: { label: 'Fail', color: URGENT, bg: URGENT_SOFT, border: URGENT_BORDER },
  needs_review: {
    label: 'Needs review',
    color: T.muted,
    bg: 'rgba(26, 26, 23, 0.05)',
    border: T.borderSubtle,
  },
};

const METHOD_LABEL: Record<DecisionMethod, string> = {
  deterministic: 'Deterministic',
  model: 'Model',
  human: 'Human',
};

/** Human label + tone for the overall verdict header. */
const VERDICT_LABEL: Record<EligibilityVerdict, string> = {
  eligible: 'Eligible',
  likely_eligible: 'Likely eligible',
  unknown: 'Unknown',
  ineligible: 'Not eligible',
};

const panelStyle: React.CSSProperties = {
  ...grantsGlass('surface'),
  borderRadius: 18,
  padding: 18,
  fontFamily: T.font,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const cardStyle: React.CSSProperties = {
  background: 'transparent',
  borderBottom: `1px solid ${T.borderSubtle}`,
  padding: '10px 4px',
};

const emptyBoxStyle: React.CSSProperties = {
  ...cardStyle,
  color: T.muted,
  fontSize: '0.86rem',
  textAlign: 'center',
  padding: '1.5rem',
};

const pillBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  borderRadius: '999px',
  padding: '0.1rem 0.55rem',
  fontSize: '0.72rem',
  fontWeight: 600,
  letterSpacing: '0.01em',
  flexShrink: 0,
};

function StatusPill({ status }: { status: EligibilityStatus }): React.ReactElement {
  const s = STATUS_STYLE[status];
  return (
    <span
      data-testid="eligibility-status-pill"
      data-status={status}
      style={{ ...pillBase, color: s.color, background: s.bg, border: `1px solid ${s.border}` }}
    >
      {s.label}
    </span>
  );
}

function DecisionStatusPill({ status }: { status: DecisionStatus }): React.ReactElement {
  const s = DECISION_STATUS_STYLE[status];
  return (
    <span
      data-testid="eligibility-status-pill"
      data-status={status}
      style={{ ...pillBase, color: s.color, background: s.bg, border: `1px solid ${s.border}` }}
    >
      {s.label}
    </span>
  );
}

function MethodBadge({ method }: { method: DecisionMethod }): React.ReactElement {
  return (
    <span
      data-testid="eligibility-method-badge"
      data-method={method}
      style={{
        ...pillBase,
        color: T.muted,
        background: 'rgba(26, 26, 23, 0.04)',
        border: `1px solid ${T.borderSubtle}`,
      }}
    >
      {METHOD_LABEL[method]}
    </span>
  );
}

function CriterionRow({ criterion }: { criterion: EligibilityCriterion }): React.ReactElement {
  const citationLabel = criterion.citation
    ? criterion.citation.refId.trim() || criterion.citation.kind || 'NOFO source'
    : null;
  return (
    <li data-testid="eligibility-criterion" style={{ ...cardStyle, listStyle: 'none' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
        }}
      >
        <span style={{ color: T.ink, fontSize: '0.9rem', fontWeight: 600 }}>{criterion.label}</span>
        <StatusPill status={criterion.status} />
      </div>
      {criterion.reason && (
        <p style={{ margin: '0.4rem 0 0', color: T.muted, fontSize: '0.84rem', lineHeight: 1.45 }}>
          {criterion.reason}
        </p>
      )}
      {criterion.citation && citationLabel && (
        <div style={{ marginTop: '0.55rem' }}>
          <CitationChip label={citationLabel} snippet={criterion.citation.snippet} />
        </div>
      )}
    </li>
  );
}

function DecisionRow({ decision }: { decision: EligibilityDecision }): React.ReactElement {
  const citationLabel = decision.citation
    ? decision.citation.refId.trim() || decision.citation.kind || 'NOFO source'
    : null;
  return (
    <li data-testid="eligibility-decision" style={{ ...cardStyle, listStyle: 'none' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ color: T.ink, fontSize: '0.9rem', fontWeight: 600 }}>
          {decision.criterionLabel}
        </span>
        <span
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}
        >
          <MethodBadge method={decision.method} />
          <DecisionStatusPill status={decision.status} />
        </span>
      </div>
      {decision.reason && (
        <p style={{ margin: '0.4rem 0 0', color: T.muted, fontSize: '0.84rem', lineHeight: 1.45 }}>
          {decision.reason}
        </p>
      )}
      {decision.citation && citationLabel && (
        <div style={{ marginTop: '0.55rem' }}>
          <CitationChip label={citationLabel} snippet={decision.citation.snippet} />
        </div>
      )}
    </li>
  );
}

function VerdictHeader({
  verdict,
  analyzedAt,
  metCount,
  totalCount,
}: {
  verdict: EligibilityVerdict;
  analyzedAt: string | null;
  metCount: number;
  totalCount: number;
}): React.ReactElement {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <span
          style={{ color: GRANTS_ACCENT, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em' }}
        >
          ELIGIBILITY{totalCount > 0 ? ` · ${metCount} OF ${totalCount} MET` : ' VERDICT'}
        </span>
        <span
          data-testid="eligibility-verdict"
          data-verdict={verdict}
          style={{
            color: T.gold,
            background: T.goldSoft,
            borderRadius: '999px',
            padding: '0.15rem 0.7rem',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          {VERDICT_LABEL[verdict]}
        </span>
      </div>
      <span style={{ fontSize: 12, color: T.muted }}>
        {analyzedAt
          ? `Analyzed ${new Date(analyzedAt).toLocaleDateString()} · one line per rule`
          : 'Requirements reads the same way, one line per rule'}
      </span>
    </div>
  );
}

const EligibilityPanel: React.FC<EligibilityPanelProps> = ({
  trail,
  decisions = [],
  missingData = [],
}) => {
  const model = useMemo(() => readEligibilityTrail(trail), [trail]);

  if (!model) {
    return (
      <div style={panelStyle}>
        <div role="status" data-testid="eligibility-empty" style={emptyBoxStyle}>
          No eligibility analysis on file for this application. Re-run intake to build one.
        </div>
      </div>
    );
  }

  const totalCount = decisions.length > 0 ? decisions.length : model.criteria.length;
  const metCount =
    decisions.length > 0
      ? decisions.filter((d) => d.status === 'pass').length
      : model.criteria.filter((c) => c.status === 'pass').length;

  const listStyle: React.CSSProperties = {
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
  };

  return (
    <div style={panelStyle}>
      <VerdictHeader
        verdict={model.verdict}
        analyzedAt={model.analyzedAt}
        metCount={metCount}
        totalCount={totalCount}
      />

      {decisions.length > 0 ? (
        <ul style={listStyle}>
          {decisions.map((decision) => (
            <DecisionRow
              key={`${decision.criterionLabel}-${decision.orderIndex}`}
              decision={decision}
            />
          ))}
        </ul>
      ) : model.criteria.length === 0 ? (
        <div role="status" data-testid="eligibility-no-criteria" style={emptyBoxStyle}>
          No individual criteria were extracted. The verdict above reflects the overall analysis.
        </div>
      ) : (
        <ul style={listStyle}>
          {model.criteria.map((criterion, index) => (
            <CriterionRow key={`${criterion.label}-${index}`} criterion={criterion} />
          ))}
        </ul>
      )}

      <MissingDataQuestions items={missingData} />

      <div style={{ fontSize: 12, color: T.muted }}>
        Phil read these from the NOFO. If one is wrong, say so and he rereads the document with you.
      </div>
    </div>
  );
};

export default EligibilityPanel;
