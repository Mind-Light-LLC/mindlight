import React, { useMemo, useState } from 'react';
import type {
  CreateDonorAutomationRuleInput,
  DonorAutomationActionKind,
  DonorAutomationTriggerKind,
} from '@api';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import {
  ACTION_CATALOG,
  ACTION_KINDS,
  TRIGGER_CATALOG,
  TRIGGER_KINDS,
  describeRule,
} from './automationCatalog';

interface AutomationBuilderProps {
  nonprofitId: string;
  saving: boolean;
  onSave: (input: CreateDonorAutomationRuleInput) => void;
  onCancel: () => void;
}

function choiceStyle(selected: boolean): React.CSSProperties {
  return {
    padding: '0.35rem 0.7rem',
    borderRadius: '999px',
    fontSize: '0.74rem',
    fontWeight: 700,
    cursor: 'pointer',
    color: selected ? T.accent : T.muted,
    background: selected ? T.accentSoft : 'transparent',
    border: `1px solid ${selected ? 'rgba(219, 39, 119, 0.28)' : T.borderSubtle}`,
  };
}

const labelStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 800,
  color: T.muted,
  textTransform: 'uppercase',
  letterSpacing: '0.4px',
};

/**
 * The inline rule builder. It composes the SAME sentence `describeRule` renders
 * on the saved row, live, as the user picks. What you read while building is
 * exactly what the rule will say afterwards, because there is only one composer.
 */
export function AutomationBuilder({
  nonprofitId,
  saving,
  onSave,
  onCancel,
}: AutomationBuilderProps) {
  const [triggerKind, setTriggerKind] = useState<DonorAutomationTriggerKind>('gift_at_or_above');
  const [actionKind, setActionKind] = useState<DonorAutomationActionKind>('draft_thank_you');
  const param = TRIGGER_CATALOG[triggerKind].param;
  const [values, setValues] = useState<Record<string, number>>({});
  const value = values[param.key] ?? param.fallback;
  const [name, setName] = useState('');

  const sentence = useMemo(
    () => describeRule(triggerKind, { [param.key]: value }, actionKind),
    [triggerKind, param.key, value, actionKind],
  );
  const defaultName = `${TRIGGER_CATALOG[triggerKind].label} to ${ACTION_CATALOG[actionKind].label.toLowerCase()}`;

  const save = () => {
    onSave({
      nonprofit_id: nonprofitId,
      name: name.trim() || defaultName,
      trigger_kind: triggerKind,
      trigger_config: { [param.key]: value },
      action_kind: actionKind,
      action_config: {},
    });
  };

  return (
    <div
      style={{
        padding: '1rem 1.1rem',
        background: T.bgSurface,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <span style={labelStyle}>When</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {TRIGGER_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setTriggerKind(kind)}
              style={choiceStyle(kind === triggerKind)}
            >
              {TRIGGER_CATALOG[kind].label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: T.muted }}>{param.label}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
          {param.prefix && (
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: T.muted }}>
              {param.prefix}
            </span>
          )}
          <input
            type="number"
            min={param.min}
            max={param.max}
            step={param.step}
            value={value}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, [param.key]: Number(e.target.value) }))
            }
            aria-label={param.label}
            style={{
              width: '6.5rem',
              padding: '0.35rem 0.5rem',
              borderRadius: '8px',
              border: `1px solid ${T.borderSubtle}`,
              background: T.card,
              color: T.ink,
              fontSize: '0.82rem',
              fontWeight: 700,
              fontFamily: 'inherit',
            }}
          />
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <span style={labelStyle}>Then</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {ACTION_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setActionKind(kind)}
              style={choiceStyle(kind === actionKind)}
            >
              {ACTION_CATALOG[kind].label}
            </button>
          ))}
        </div>
      </div>

      {/* The live restatement. This string is what the saved row shows. */}
      <div
        style={{
          padding: '0.6rem 0.75rem',
          borderRadius: '10px',
          background: T.accentSoft,
          border: '1px solid rgba(219, 39, 119, 0.18)',
          fontSize: '0.84rem',
          fontWeight: 700,
          color: T.ink,
          lineHeight: 1.45,
        }}
      >
        {sentence}
      </div>
      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: T.faint, lineHeight: 1.45 }}>
        {ACTION_CATALOG[actionKind].governance}
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={defaultName}
          aria-label="Rule name"
          style={{
            flex: '1 1 14rem',
            minWidth: 0,
            padding: '0.4rem 0.6rem',
            borderRadius: '8px',
            border: `1px solid ${T.borderSubtle}`,
            background: T.card,
            color: T.ink,
            fontSize: '0.82rem',
            fontWeight: 600,
            fontFamily: 'inherit',
          }}
        />
        <button
          type="button"
          onClick={save}
          disabled={saving}
          style={{
            padding: '0.45rem 0.9rem',
            borderRadius: '9px',
            border: 'none',
            background: DONORS_ACCENT,
            color: ON_ACCENT,
            fontSize: '0.8rem',
            fontWeight: 800,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Save rule'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            border: `1px solid ${T.borderSubtle}`,
            background: 'transparent',
            color: T.muted,
            fontSize: '0.8rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
