import React from 'react';
import { Trash2 } from 'lucide-react';
import type { DonorAutomationRule } from '@api';
import { radius } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { describeRule } from './automationCatalog';
import { describeLastChecked, type AutomationMatch } from './automationModel';
import type { RuleCheckReport } from './useDonorAutomations';

interface AutomationRowProps {
  rule: DonorAutomationRule;
  matches: AutomationMatch[];
  report?: RuleCheckReport;
  onToggle: () => void;
  onDelete: () => void;
}

export function AutomationRow({ rule, matches, report, onToggle, onDelete }: AutomationRowProps) {
  const sentence = describeRule(rule.trigger_kind, rule.trigger_config, rule.action_kind);
  const checked = describeLastChecked(rule.last_evaluated_at, new Date());
  const acted = report?.outcomes.filter((o) => o.ok).length ?? 0;
  const aloneLine =
    rule.action_kind === 'draft_thank_you'
      ? 'Phil drafts alone; a person approves in Outreach before anything sends.'
      : 'Phil posts a follow-up task to you alone; nothing is sent to the donor.';

  const context = [
    checked,
    matches.length === 0 ? 'No matches now' : `${matches.length} matched`,
    acted > 0 ? `${acted} acted on` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.7rem 0',
        borderBottom: `1px solid ${T.borderSubtle}`,
        opacity: rule.is_active ? 1 : 0.65,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: T.ink }}>{rule.name}</div>
        <div style={{ fontSize: '0.76rem', fontWeight: 600, color: T.muted, marginTop: '0.12rem' }}>
          {sentence} {aloneLine}
        </div>
        <div style={{ fontSize: '0.7rem', color: T.faint, marginTop: '0.15rem' }}>{context}</div>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Retire ${rule.name}`}
        style={{
          background: 'transparent',
          border: 'none',
          color: T.muted,
          cursor: 'pointer',
          padding: '0.25rem',
        }}
      >
        <Trash2 size={13} />
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={rule.is_active}
        aria-label={rule.name}
        onClick={onToggle}
        style={{
          position: 'relative',
          width: '44px',
          height: '24px',
          flexShrink: 0,
          borderRadius: radius.full,
          border: 'none',
          background: rule.is_active ? T.gold : T.borderStrong,
          cursor: 'pointer',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '3px',
            left: rule.is_active ? '22px' : '3px',
            width: '18px',
            height: '18px',
            borderRadius: radius.full,
            background: ON_ACCENT,
          }}
        />
      </button>
    </div>
  );
}
