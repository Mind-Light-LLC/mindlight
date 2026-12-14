import React, { useState } from 'react';
import {
  clearinghouseApi,
  stakeholderSettingsDataApi,
  type NonNonprofitRoleDoorKind,
  type StakeholderSettingsBundle,
} from '@api';
import { useToast } from '@components/ui/Toast';
import Checkbox from '@components/ui/Checkbox';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { SettingsPanelHeader } from '../shell/SettingsPanelHeader';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

export const STAKEHOLDER_INPUT_STYLE: React.CSSProperties = {
  width: '100%',
  maxWidth: 360,
  padding: '0.45rem 0.7rem',
  borderRadius: T.radiusField,
  border: `1px solid ${T.borderStrong}`,
  background: T.field,
  color: T.ink,
  fontFamily: T.font,
  fontSize: '0.84rem',
};

export const STAKEHOLDER_PRIMARY_BTN_STYLE: React.CSSProperties = {
  padding: '0.45rem 0.95rem',
  borderRadius: T.radiusPill,
  border: `1px solid ${T.gold}`,
  background: T.gold,
  color: T.goldInk,
  fontFamily: T.font,
  fontSize: '0.8rem',
  fontWeight: 700,
  cursor: 'pointer',
};

export const STAKEHOLDER_PILL_BTN_STYLE: React.CSSProperties = {
  padding: '0.4rem 0.85rem',
  borderRadius: T.radiusPill,
  border: `1px solid ${T.borderStrong}`,
  background: T.card,
  color: T.ink,
  fontFamily: T.font,
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
};

const formatUsd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

export interface StakeholderSubPanelProps {
  principalKind: NonNonprofitRoleDoorKind;
  principalId: string;
  bundle: StakeholderSettingsBundle | null;
  canManage: boolean;
  onReload: () => void;
}

export function StakeholderMatchingRulesPanel({
  principalKind,
  principalId,
  bundle,
  canManage,
  onReload,
}: StakeholderSubPanelProps): React.ReactElement {
  const toast = useToast();
  const csr = bundle?.csrPolicy;
  const [poolDollars, setPoolDollars] = useState(
    String(Math.round((csr?.annual_pool_cents ?? 50000000) / 100)),
  );
  const [matchRatio, setMatchRatio] = useState(String(csr?.match_ratio ?? 1));
  const [capDollars, setCapDollars] = useState(
    String(Math.round((csr?.per_employee_cap_cents ?? 200000) / 100)),
  );
  const [autoLimitDollars, setAutoLimitDollars] = useState(
    String(Math.round((csr?.team_grant_auto_limit_cents ?? 250000) / 100)),
  );
  const [coverFees, setCoverFees] = useState(csr?.cover_processing_fees ?? true);
  const [requireAb488, setRequireAb488] = useState(csr?.require_ca_ab488_verified ?? true);
  const [rfpTitle, setRfpTitle] = useState('');
  const [rfpPoolDollars, setRfpPoolDollars] = useState('100000');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSaveCorporateRules = async () => {
    setFormError(null);
    const res = await stakeholderSettingsDataApi.upsertCorporateMatchingRules({
      principalId,
      annualPoolCents: Math.max(0, Math.round(Number(poolDollars) * 100)),
      matchRatio: Number(matchRatio) || 1,
      perEmployeeCapCents: Math.max(0, Math.round(Number(capDollars) * 100)),
      teamGrantAutoLimitCents: Math.max(0, Math.round(Number(autoLimitDollars) * 100)),
      coverProcessingFees: coverFees,
      requireCaAb488Verified: requireAb488,
    });
    if (res.error) {
      setFormError(res.error.message);
      toast.error(res.error.message);
      return;
    }
    toast.success('Matching and volunteer grant rules saved.');
    onReload();
  };

  const handleCreateRfp = async () => {
    setFormError(null);
    const res = await clearinghouseApi.createFoundationGrantRfp({
      foundationPrincipalId: principalId,
      title: rfpTitle.trim() || 'Community Resilience Open Call',
      totalPoolCents: Math.max(0, Math.round(Number(rfpPoolDollars) * 100)),
      status: 'open',
    });
    if (res.error) {
      setFormError(res.error.message);
      toast.error(res.error.message);
      return;
    }
    setRfpTitle('');
    toast.success('Foundation grant call published.');
    onReload();
  };

  const textInputs: ReadonlyArray<[string, string, (v: string) => void]> = [
    ['Annual CSR pool (USD)', poolDollars, setPoolDollars],
    ['Match ratio', matchRatio, setMatchRatio],
    ['Per-employee annual cap (USD)', capDollars, setCapDollars],
    ['Team volunteer auto-stage limit (USD)', autoLimitDollars, setAutoLimitDollars],
  ];

  if (principalKind === 'corporate') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <SettingsPanelHeader
          title="Employee Matching & Volunteer Grant Rules"
          description="Set annual CSR pool, match ratio, per-employee caps, and California AB 488 verification."
        />
        <SettingsGroup title="Matching parameters">
          {textInputs.map(([label, val, setter], idx) => (
            <SettingsRow
              key={label}
              first={idx === 0}
              label={label}
              control={
                <input
                  aria-label={label}
                  style={STAKEHOLDER_INPUT_STYLE}
                  value={val}
                  disabled={!canManage}
                  onChange={(e) => setter(e.target.value)}
                />
              }
            />
          ))}
          <SettingsRow
            label="Cover processing fees"
            control={
              <Checkbox
                aria-label="Cover processing fees"
                checked={coverFees}
                disabled={!canManage}
                onChange={(e) => setCoverFees(e.target.checked)}
              />
            }
          />
          <SettingsRow
            label="Require California AB 488 standing"
            control={
              <Checkbox
                aria-label="Require California AB 488 standing"
                checked={requireAb488}
                disabled={!canManage}
                onChange={(e) => setRequireAb488(e.target.checked)}
              />
            }
          />
        </SettingsGroup>
        <div>
          <button
            type="button"
            style={STAKEHOLDER_PRIMARY_BTN_STYLE}
            disabled={!canManage}
            data-testid="save-csr-rules-btn"
            onClick={() => void handleSaveCorporateRules()}
          >
            Save matching rules
          </button>
        </div>
      </div>
    );
  }

  if (principalKind === 'foundation') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <SettingsPanelHeader
          title="RFP & Grant Award Rules"
          description="Manage active requests for proposals and California registry eligibility checks."
        />
        {formError ? <p role="alert">{formError}</p> : null}
        <SettingsGroup title="Published calls">
          {(bundle?.foundationRfps ?? []).length === 0 ? (
            <SettingsRow
              first
              label="No open calls yet"
              description="Publish your first RFP below."
            />
          ) : (
            (bundle?.foundationRfps ?? []).map((rfp, i) => (
              <SettingsRow
                key={rfp.id}
                first={i === 0}
                label={rfp.title}
                description={`${formatUsd(rfp.total_pool_cents)} pool (${rfp.status})`}
              />
            ))
          )}
        </SettingsGroup>
        <SettingsGroup title="New grant call">
          <SettingsRow
            first
            stack
            label="Call title"
            control={
              <input
                aria-label="Call title"
                style={STAKEHOLDER_INPUT_STYLE}
                value={rfpTitle}
                onChange={(e) => setRfpTitle(e.target.value)}
              />
            }
          />
          <SettingsRow
            label="Award pool (USD)"
            control={
              <input
                aria-label="Award pool (USD)"
                style={STAKEHOLDER_INPUT_STYLE}
                value={rfpPoolDollars}
                onChange={(e) => setRfpPoolDollars(e.target.value)}
              />
            }
          />
        </SettingsGroup>
        <div>
          <button
            type="button"
            style={STAKEHOLDER_PRIMARY_BTN_STYLE}
            onClick={() => void handleCreateRfp()}
          >
            Publish grant call
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title={
          principalKind === 'board'
            ? 'Fiduciary Review Thresholds'
            : principalKind === 'donor'
              ? 'Recurring Giving & Match Preferences'
              : 'Allowance Guardrails'
        }
        description="Governed rules enforced before records or disbursements settle."
      />
      <SettingsGroup title="Active guardrails">
        <SettingsRow
          first
          label={
            principalKind === 'beneficiary' ? 'Approved spend categories' : 'Human approval posture'
          }
          description={
            principalKind === 'beneficiary'
              ? 'Groceries, transit, and utilities verified with zero personal address storage.'
              : 'Every outward grant, fiduciary vote, or recurring gift requires named confirmation.'
          }
        />
      </SettingsGroup>
    </div>
  );
}
