import { useId, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { typography } from '@styles/tokens';
import {
  CaseActionReviewCard,
  DisbursementReviewCard,
  MonitorProposalReviewCard,
  VerificationReviewCard,
} from './reviewAppCards';
import type { WorkItemDomainReview } from './reviewAppModel';

export {
  CaseActionReviewCard,
  DisbursementReviewCard,
  MonitorProposalReviewCard,
  VerificationReviewCard,
};

export interface WorkItemDomainReviewAppProps {
  review: WorkItemDomainReview;
  /** `inline` adds a collapsible detail disclosure for TaskRow; `sheet` renders full-width in FocusedWorkItemSheet. */
  mode?: 'inline' | 'sheet';
  /** Inline mode defaults open on pending items and collapsed on resolved items. */
  defaultExpanded?: boolean;
}

const toggleBtnStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  minHeight: '44px',
  padding: '0.2rem 0.5rem',
  border: 'none',
  borderRadius: '0.5rem',
  background: 'transparent',
  color: 'var(--ml-color-text-muted)',
  fontFamily: typography.family,
  fontSize: '0.75rem',
  fontWeight: 700,
  cursor: 'pointer',
};

function renderReviewCard(review: WorkItemDomainReview): JSX.Element | null {
  switch (review.kind) {
    case 'verification':
      return <VerificationReviewCard review={review} />;
    case 'disbursement':
      return <DisbursementReviewCard review={review} />;
    case 'case_action':
      return <CaseActionReviewCard review={review} />;
    case 'monitor_proposal':
      return <MonitorProposalReviewCard review={review} />;
    default: {
      const unhandled: never = review;
      void unhandled;
      return null;
    }
  }
}

export function WorkItemDomainReviewApp({
  review,
  mode = 'inline',
  defaultExpanded = true,
}: WorkItemDomainReviewAppProps): JSX.Element {
  const panelId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (mode === 'sheet') {
    return <div data-testid="work-item-domain-review-sheet">{renderReviewCard(review)}</div>;
  }

  return (
    <div style={{ marginTop: '0.35rem' }} data-testid="work-item-domain-review-inline">
      <button
        type="button"
        style={toggleBtnStyle}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
        {expanded ? 'Hide review details' : 'Show review details'}
      </button>
      {expanded ? <div id={panelId}>{renderReviewCard(review)}</div> : null}
    </div>
  );
}
