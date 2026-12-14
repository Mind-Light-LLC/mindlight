import React from 'react';
import { CalendarClock, FileText, ListChecks } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T } from '../grantWorkspaceTokens';
import type { NofoEligibilitySnapshot } from '../../types/intake';

export interface NofoRequirementsSummaryProps {
  analysis: NofoEligibilitySnapshot | null;
  /** How many items to show per group before the "and N more" line. */
  limit?: number;
}

/**
 * What this funder asks for, under the verdict.
 *
 * WHY IT LIVES HERE NOW. The deadlines, required documents, and stated criteria
 * the extractor pulled out of the NOFO used to render only in
 * `EligibilityNofoPanel`, inside a SECOND modal that opened on top of the intake
 * modal at the same moment (see the note on `NofoIntakeModal`). Collapsing the
 * two windows would have thrown this content away, so it moves here instead:
 * the same facts, on the one surface that survives.
 *
 * It is deliberately a summary and not a checklist. The real, tracked checklist
 * is the Requirements stage, which intake writes as cited rows. Repeating that
 * in full at the decision moment would bury the only question this window asks,
 * which is whether to keep the grant at all. Each group shows the first few and
 * says how many more there are, so the size of the ask is honest without the
 * detail competing with the verdict.
 *
 * Renders nothing when the extractor produced none of the three, rather than
 * three empty headings that imply the document had no requirements.
 */

const GROUP_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.6rem',
  minWidth: 0,
};

function Group({
  icon: Icon,
  label,
  items,
  limit,
  testId,
}: {
  icon: LucideIcon;
  label: string;
  items: string[];
  limit: number;
  testId: string;
}) {
  if (items.length === 0) return null;
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;

  return (
    <div style={GROUP_STYLE} data-testid={testId}>
      <Icon size={15} color={T.muted} aria-hidden style={{ flexShrink: 0, marginTop: '0.15rem' }} />
      <div style={{ minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: T.muted,
            fontFamily: T.font,
            marginBottom: '0.3rem',
          }}
        >
          {label}
        </span>
        <ul style={{ margin: 0, paddingLeft: '1rem', display: 'grid', gap: '0.25rem' }}>
          {shown.map((item) => (
            <li
              key={item}
              style={{
                fontSize: '0.82rem',
                lineHeight: 1.5,
                color: T.ink,
                opacity: 0.85,
                fontFamily: T.font,
              }}
            >
              {item}
            </li>
          ))}
        </ul>
        {rest > 0 ? (
          <span
            style={{
              display: 'block',
              marginTop: '0.3rem',
              fontSize: '0.76rem',
              color: T.muted,
              fontFamily: T.font,
            }}
          >
            and {rest} more, tracked in Requirements.
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Trim, drop blanks, and de-duplicate. The extractor repeats itself. */
function clean(raw: string[] | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const value = entry.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

const NofoRequirementsSummary: React.FC<NofoRequirementsSummaryProps> = ({
  analysis,
  limit = 3,
}) => {
  if (!analysis) return null;

  const deadlines = clean(analysis.deadlines);
  const documents = clean(analysis.required_documents);
  const criteria = clean(analysis.eligibility_criteria);

  if (deadlines.length === 0 && documents.length === 0 && criteria.length === 0) return null;

  return (
    <div
      data-testid="nofo-requirements-summary"
      style={{
        marginTop: '1.15rem',
        paddingTop: '1rem',
        borderTop: `1px solid ${T.borderSubtle}`,
        display: 'grid',
        gap: '0.95rem',
      }}
    >
      <Group
        icon={CalendarClock}
        label="Deadlines"
        items={deadlines}
        limit={limit}
        testId="nofo-summary-deadlines"
      />
      <Group
        icon={FileText}
        label="Documents to attach"
        items={documents}
        limit={limit}
        testId="nofo-summary-documents"
      />
      <Group
        icon={ListChecks}
        label="Stated eligibility"
        items={criteria}
        limit={limit}
        testId="nofo-summary-criteria"
      />
    </div>
  );
};

export default NofoRequirementsSummary;
