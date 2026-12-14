import React, { useMemo, useState } from 'react';
import { Zap } from 'lucide-react';
import type {
  CreateDonorAutomationRuleInput,
  DonorAutomationActionKind,
  DonorAutomationRule,
  DonorAutomationTriggerKind,
} from '@api';
import { GlassCard, SkeletonRow } from '@components/ui/glass';
import { radius } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { AutomationRow } from './AutomationRow';
import { describeRule } from './automationCatalog';
import {
  MAX_ACTIONS_PER_CHECK,
  useDonorAutomations,
  type RuleCheckReport,
} from './useDonorAutomations';

interface AutomationsViewProps {
  donations: unknown[];
  nonprofitId?: string;
  evaluable?: boolean;
}

const STARTER_RULES: ReadonlyArray<{
  name: string;
  triggerKind: DonorAutomationTriggerKind;
  triggerConfig: Record<string, number>;
  actionKind: DonorAutomationActionKind;
}> = [
  {
    name: 'Draft a thank-you for first-time donors within 30 days',
    triggerKind: 'first_gift',
    triggerConfig: { withinDays: 30 },
    actionKind: 'draft_thank_you',
  },
  {
    name: 'Draft a thank-you for gifts of $500 or more',
    triggerKind: 'gift_at_or_above',
    triggerConfig: { minAmount: 500 },
    actionKind: 'draft_thank_you',
  },
  {
    name: 'Post a follow-up task when a donor goes quiet',
    triggerKind: 'gone_quiet',
    triggerConfig: { cadenceMultiple: 2 },
    actionKind: 'create_task',
  },
];

const colStyle: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.5rem' };
const kickerStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 800,
  letterSpacing: '0.12em',
  color: T.accent,
  textTransform: 'uppercase',
};
const panelStyle: React.CSSProperties = {
  borderRadius: radius.xl,
  padding: '1.1rem 1.25rem',
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.6rem',
};
const headerRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '0.6rem',
  flexWrap: 'wrap',
};
const subStyle: React.CSSProperties = { fontSize: '0.76rem', fontWeight: 600, color: T.muted };

function buildWeeklyRuns(
  rules: readonly DonorAutomationRule[],
  reports: Readonly<Record<string, RuleCheckReport>>,
) {
  const entries: Array<{ key: string; headline: string; badge: string }> = [];
  for (const rule of rules) {
    const acted = reports[rule.id]?.outcomes.filter((o) => o.ok).length ?? 0;
    if (acted > 0) {
      const isDraft = rule.action_kind === 'draft_thank_you';
      entries.push({
        key: rule.id,
        headline: isDraft
          ? `${acted} thank-you ${acted === 1 ? 'draft' : 'drafts'} queued`
          : `${acted} follow-up ${acted === 1 ? 'task' : 'tasks'} posted`,
        badge: isDraft ? 'Queued' : 'Done',
      });
    }
  }
  return entries;
}

const AutomationsView = ({ donations, nonprofitId, evaluable = true }: AutomationsViewProps) => {
  const { rules, loading, error, reports, matchesByRule, createRule, toggleRule, removeRule } =
    useDonorAutomations(nonprofitId, donations, { evaluate: evaluable });
  const [saving, setSaving] = useState(false);
  const canAuthor = evaluable && Boolean(nonprofitId);

  const save = async (input: CreateDonorAutomationRuleInput) => {
    setSaving(true);
    await createRule(input);
    setSaving(false);
  };

  const weeklyRuns = useMemo(() => buildWeeklyRuns(rules, reports), [rules, reports]);

  if (loading) {
    return (
      <GlassCard accent={DONORS_ACCENT} padding="1.4rem">
        <SkeletonRow aria-label="Loading automations" />
      </GlassCard>
    );
  }

  const activeCount = rules.filter((r) => r.is_active).length;
  const offCount = rules.length > 0 ? rules.length - activeCount : STARTER_RULES.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <GlassCard accent={DONORS_ACCENT} padding="0.85rem 1.2rem">
        <span style={{ ...subStyle, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <Zap size={14} color={T.accent} />
          <span>
            {evaluable
              ? `Checked in this browser on tab open (up to ${MAX_ACTIONS_PER_CHECK} per check).`
              : 'Open Donors to check and edit these rules.'}
          </span>
        </span>
      </GlassCard>

      {error && <span style={{ ...subStyle, color: T.danger }}>{error}</span>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(22rem, 1fr))',
          gap: '1rem',
        }}
      >
        <section aria-label="Rules" style={panelStyle}>
          <div style={headerRowStyle}>
            <span style={kickerStyle}>WHAT PHIL DOES WITHOUT ASKING</span>
            <span style={subStyle}>
              {activeCount} on, {offCount} off
            </span>
          </div>

          {rules.length === 0 ? (
            <div style={colStyle}>
              {STARTER_RULES.map((p) => (
                <div
                  key={p.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.7rem',
                    padding: '0.6rem 0',
                    borderBottom: `1px solid ${T.borderSubtle}`,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: T.ink }}>
                      {p.name}
                    </div>
                    <div style={subStyle}>
                      {describeRule(p.triggerKind, p.triggerConfig, p.actionKind)}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={false}
                    aria-label={p.name}
                    disabled={!canAuthor || saving || !nonprofitId}
                    onClick={() =>
                      nonprofitId &&
                      void save({
                        nonprofit_id: nonprofitId,
                        name: p.name,
                        trigger_kind: p.triggerKind,
                        trigger_config: p.triggerConfig,
                        action_kind: p.actionKind,
                        action_config: {},
                      })
                    }
                    style={{
                      position: 'relative',
                      width: '44px',
                      height: '24px',
                      flexShrink: 0,
                      borderRadius: radius.full,
                      border: 'none',
                      background: T.borderStrong,
                      cursor: canAuthor && !saving ? 'pointer' : 'not-allowed',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: '3px',
                        left: '3px',
                        width: '18px',
                        height: '18px',
                        borderRadius: radius.full,
                        background: ON_ACCENT,
                      }}
                    />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div style={colStyle}>
              {rules.map((rule) => (
                <AutomationRow
                  key={rule.id}
                  rule={rule}
                  matches={matchesByRule[rule.id] ?? []}
                  report={reports[rule.id]}
                  onToggle={() => void toggleRule(rule)}
                  onDelete={() => void removeRule(rule)}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-label="What ran" style={panelStyle}>
          <div style={headerRowStyle}>
            <span style={kickerStyle}>WHAT RAN THIS WEEK</span>
            <span style={subStyle}>also in Memory and files</span>
          </div>
          {weeklyRuns.length === 0 ? (
            <div style={subStyle}>No automation actions recorded this week.</div>
          ) : (
            <div style={colStyle}>
              {weeklyRuns.map((entry) => (
                <div
                  key={entry.key}
                  style={{
                    ...headerRowStyle,
                    padding: '0.5rem 0.7rem',
                    borderRadius: radius.lg,
                    background: T.inkWash,
                  }}
                >
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: T.ink }}>
                    {entry.headline}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: T.success }}>
                    {entry.badge}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AutomationsView;
