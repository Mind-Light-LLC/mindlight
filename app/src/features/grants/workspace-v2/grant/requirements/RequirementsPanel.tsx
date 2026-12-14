import React from 'react';
import { ClipboardList } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  grantsGlass,
} from '../../grantWorkspaceTokens';
import { GrantShellEmptyState } from '../../portfolio/shells';
import { useGrantRequirements } from '../../hooks/useGrantRequirements';
import type { ExtractedRequirement, RequirementKind } from '@api';
import { RequirementGroup } from './RequirementGroup';

/**
 * The Requirements stage (Board 37): shares one body shape with Eligibility.
 * The normalized, cited breakdown the NOFO parser extracted during intake,
 * grouped by kind into labelled groups and each row cited back to its source
 * passage via the existing `CitationChip`.
 *
 * Honest framing: a pre-existing application parsed before this wave has no rows and
 * shows the shell empty state (no fabricated rows). A present-but-empty group is
 * omitted, not shown as an empty header. An un-cited row renders no chip. The read
 * runs through `@api` under RLS; there is no service-role path here.
 */

export interface RequirementsPanelProps {
  applicationId: string;
}

const GROUPS: ReadonlyArray<{ title: string; kinds: ReadonlyArray<RequirementKind> }> = [
  { title: 'Timeline and funding', kinds: ['deadline', 'funding'] },
  { title: 'Eligibility', kinds: ['eligibility'] },
  { title: 'Required sections', kinds: ['section'] },
  { title: 'Required attachments', kinds: ['attachment'] },
  { title: 'Review criteria', kinds: ['review_criterion'] },
  { title: 'Reporting and compliance', kinds: ['reporting'] },
];

function rowsForKinds(
  rows: ExtractedRequirement[],
  kinds: ReadonlyArray<RequirementKind>,
): ExtractedRequirement[] {
  return rows.filter((row) => kinds.includes(row.kind));
}

export const RequirementsPanel: React.FC<RequirementsPanelProps> = ({ applicationId }) => {
  const { requirements, loading, error } = useGrantRequirements(applicationId);

  if (loading) {
    return (
      <div role="status" style={{ color: T.muted, fontSize: '0.85rem', fontFamily: T.font }}>
        Loading requirements...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" style={{ color: T.muted, fontSize: '0.85rem', fontFamily: T.font }}>
        We could not load the requirements for this application. Please try again.
      </div>
    );
  }

  if (requirements.length === 0) {
    return (
      <GrantShellEmptyState
        icon={ClipboardList}
        title="Requirements"
        description="The requirements, deadlines, and eligibility rules we extract from this NOFO will appear here, each cited back to the source page. Re-parse the solicitation to populate this stage."
        data-testid="requirements-empty"
      />
    );
  }

  return (
    <section
      data-testid="requirements-panel"
      aria-label="Requirements"
      style={{
        ...grantsGlass('surface'),
        borderRadius: 22,
        padding: '20px 24px 22px',
        background: T.card,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        fontFamily: T.font,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: GRANTS_ACCENT,
            textTransform: 'uppercase',
          }}
        >
          {`REQUIREMENTS · ${requirements.length} EXTRACTED`}
        </div>
        <div style={{ fontSize: 12, color: T.muted }}>
          one line per rule with the evidence and its source
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {GROUPS.map((group) => (
          <RequirementGroup
            key={group.title}
            title={group.title}
            rows={rowsForKinds(requirements, group.kinds)}
          />
        ))}
      </div>

      <div style={{ fontSize: 12, color: T.muted }}>
        Phil read these from the NOFO. If one is wrong, say so and he rereads the document with you.
      </div>
    </section>
  );
};
