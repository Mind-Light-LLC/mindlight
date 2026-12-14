import React, { useCallback, useState } from 'react';
import { ClipboardCheck, Check } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
} from '../../workspace-v2/grantWorkspaceTokens';
import { grantsApi } from '@api';
import { useSectionCacheInvalidator } from '../../hooks/useGrantSections';
import type { GrantSection } from '../../hooks/useGrantSections';

/**
 * ComplianceRulePanel — the surface for a `formatting` section.
 *
 * A `formatting` section is not a question the organization answers. It is a
 * submission RULE the NOFO parser lifted out of the solicitation: how many
 * Investment Justifications per site, which track to select, where the package
 * is filed, what the page limits are. The workspace used to route these to the
 * narrative editor, so the outline showed them as unwritten prose and offered to
 * draft them with Phil. On the one live parsed NOFO that is four of twenty two
 * sections asking the user to compose an answer to a rule.
 *
 * So this renders the rule instead: what it says, the verbatim passage it came
 * from, and one control to acknowledge it. No textarea, no drafting affordance,
 * and nothing that implies the organization owes a narrative here.
 */

export interface ComplianceRulePanelProps {
  section: GrantSection;
}

/** Acknowledged is the only terminal state a rule can reach. */
const ACKNOWLEDGED_STATUS = 'done';

export function ComplianceRulePanel({ section }: ComplianceRulePanelProps) {
  const invalidateSections = useSectionCacheInvalidator(section.application_id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const acknowledged = section.status === ACKNOWLEDGED_STATUS;

  const handleAcknowledge = useCallback(async () => {
    setSaving(true);
    setError(null);
    // @api never throws: it resolves { data, error }. A bare await here would
    // report a rejected write as a success.
    const { error: writeError } = await grantsApi.setSectionStatus(section.id, ACKNOWLEDGED_STATUS);
    setSaving(false);
    if (writeError) {
      setError('That could not be saved. Please try again.');
      return;
    }
    invalidateSections();
  }, [section.id, invalidateSections]);

  return (
    <div
      data-testid="compliance-rule-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        padding: 20,
        fontFamily: T.font,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ClipboardCheck size={14} aria-hidden style={{ color: GRANTS_ACCENT }} />
        <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: T.muted }}>
          SUBMISSION RULE
        </span>
      </div>

      <h3
        style={{
          margin: 0,
          fontFamily: T.serif,
          fontSize: '1.05rem',
          fontWeight: 600,
          color: T.ink,
        }}
      >
        {section.title}
      </h3>

      {section.question_text && (
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: T.ink }}>
          {section.question_text}
        </p>
      )}

      {section.source_context && (
        <blockquote
          data-testid="compliance-rule-source"
          style={{
            margin: 0,
            padding: '10px 14px',
            borderLeft: `3px solid ${GRANTS_ACCENT}`,
            background: T.bgSurface,
            borderRadius: 6,
            fontSize: 13,
            lineHeight: 1.6,
            color: T.muted,
          }}
        >
          <span style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 4 }}>
            From the solicitation
          </span>
          {section.source_context}
        </blockquote>
      )}

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: T.gold }}>
          {error}
        </p>
      )}

      {acknowledged ? (
        <span
          data-testid="compliance-rule-acknowledged"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            alignSelf: 'flex-start',
            fontSize: 13,
            fontWeight: 600,
            color: GRANTS_ACCENT,
          }}
        >
          <Check size={14} aria-hidden />
          Acknowledged
        </span>
      ) : (
        <button
          type="button"
          onClick={() => void handleAcknowledge()}
          disabled={saving}
          style={{
            alignSelf: 'flex-start',
            background: T.card,
            color: T.ink,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '0.6rem',
            padding: '0.4rem 0.9rem',
            fontSize: 13,
            fontWeight: 500,
            cursor: saving ? 'default' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Mark as reviewed'}
        </button>
      )}
    </div>
  );
}

export default ComplianceRulePanel;
