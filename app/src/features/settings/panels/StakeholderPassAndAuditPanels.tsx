import React, { useState } from 'react';
import {
  ROLE_DOOR_KINDS,
  STANDARD_PASS_MCC_CATEGORIES,
  clearinghouseApi,
  issueStakeholderInviteLink,
  type PassMccAuthorizationResult,
  type RoleDoorKind,
  type StakeholderInviteRelationshipKind,
} from '@api';
import { useToast } from '@components/ui/Toast';
import CustomSelect from '@components/ui/CustomSelect';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { SettingsPanelHeader } from '../shell/SettingsPanelHeader';
import {
  STAKEHOLDER_INPUT_STYLE,
  STAKEHOLDER_PILL_BTN_STYLE,
  STAKEHOLDER_PRIMARY_BTN_STYLE,
  type StakeholderSubPanelProps,
} from './StakeholderMatchingRulesPanel';

const formatUsd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

export function StakeholderPassDisbursementsPanel({
  bundle,
}: StakeholderSubPanelProps): React.ReactElement {
  const [mcc, setMcc] = useState<string>('grocery');
  const [verdict, setVerdict] = useState<PassMccAuthorizationResult | null>(null);
  const allowances = bundle?.passAllowances ?? [];

  const handleTestCategory = () => {
    const sample = allowances[0] ?? {
      pass_status: 'active' as const,
      allowed_mcc_categories: ['grocery', 'transit', 'utility'],
      remaining_cents: 15000,
      expires_at: null,
      zero_pii_attestation: true,
    };
    setVerdict(
      clearinghouseApi.evaluatePassMccAuthorization(sample, {
        mccCategory: mcc,
        requestedCents: 2000,
      }),
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title="Mind Light Pass & Disbursements"
        description="MCC-bounded grocery, transit, and utility allowances with Zero-PII attestation."
      />
      <SettingsGroup title="Active pass allowances">
        {allowances.length === 0 ? (
          <SettingsRow
            first
            label="No pass allowances issued yet"
            description="Allowances appear here once staged by a sponsoring nonprofit."
          />
        ) : (
          allowances.map((pass, idx) => (
            <SettingsRow
              key={pass.id}
              first={idx === 0}
              label={pass.program_label}
              description={`${formatUsd(pass.remaining_cents)} remaining of ${formatUsd(pass.allowance_cents)} (${pass.allowed_mcc_categories.join(', ')})`}
            />
          ))
        )}
      </SettingsGroup>
      <SettingsGroup title="MCC authorization check ($20.00 sample)">
        <SettingsRow
          first
          label="Merchant category"
          control={
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CustomSelect
                aria-label="Merchant category"
                value={mcc}
                onChange={(e) => setMcc(e.target.value)}
                options={STANDARD_PASS_MCC_CATEGORIES.map((c) => ({
                  value: c,
                  label: c.charAt(0).toUpperCase() + c.slice(1),
                }))}
              />
              <button type="button" style={STAKEHOLDER_PILL_BTN_STYLE} onClick={handleTestCategory}>
                Check MCC
              </button>
            </div>
          }
        />
        {verdict ? (
          <SettingsRow
            label="Guardrail verdict"
            description={
              verdict.allowed
                ? `Authorized for ${verdict.normalized_mcc_category} (Zero-PII verified)`
                : `Blocked (${verdict.reason_code}): ${verdict.reason}`
            }
          />
        ) : null}
      </SettingsGroup>
    </div>
  );
}

export function StakeholderAuditInvitePanel({
  principalKind,
  principalId,
  bundle,
}: StakeholderSubPanelProps): React.ReactElement {
  const toast = useToast();
  const [targetKind, setTargetKind] = useState<RoleDoorKind>(principalKind);
  const [inviteEmail, setInviteEmail] = useState('');
  const [issuedUrl, setIssuedUrl] = useState<string | null>(null);

  const handleIssueInvite = async () => {
    const relationshipKind: StakeholderInviteRelationshipKind = 'principal_membership';
    const res = await issueStakeholderInviteLink({
      issuerPrincipalId: principalId,
      targetPrincipalKind: targetKind,
      relationshipKind,
      grantedScopes: ['workspace:read'],
      invitedEmail: inviteEmail.trim() || null,
    });
    if (res.error || !res.data) {
      toast.error(res.error?.message ?? 'Could not issue invite link.');
      return;
    }
    setIssuedUrl(res.data.inviteUrl);
    toast.success('1-link stakeholder invite generated.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SettingsPanelHeader
        title="Audit Trail, Bilateral Grants & 1-Link Partner Invite"
        description="Inspect bilateral workspace grants and generate SHA-256 hashed 1-link invites."
      />
      <SettingsGroup title="Bilateral workspace grants">
        {(bundle?.bilateralGrants ?? []).length === 0 ? (
          <SettingsRow
            first
            label="No bilateral grants active"
            description="Nothing is shared across accounts until both sides accept an invite."
          />
        ) : (
          (bundle?.bilateralGrants ?? []).map((grant, idx) => (
            <SettingsRow
              key={grant.id}
              first={idx === 0}
              label={`${grant.relationship_kind.replace(/_/g, ' ')} (${grant.status})`}
              description={`Grantor: ${grant.grantor_nonprofit_id} | Scopes: ${grant.granted_scopes.join(', ') || 'scoped'}`}
            />
          ))
        )}
      </SettingsGroup>

      <SettingsGroup title="1-Link Partner & Seat Invite">
        <SettingsRow
          first
          label="Target stakeholder role"
          control={
            <CustomSelect
              aria-label="Target stakeholder role"
              value={targetKind}
              onChange={(e) => setTargetKind(e.target.value as RoleDoorKind)}
              options={ROLE_DOOR_KINDS.map((k) => ({ value: k, label: k }))}
            />
          }
        />
        <SettingsRow
          stack
          label="Recipient email (optional)"
          control={
            <input
              aria-label="Recipient email"
              type="email"
              style={STAKEHOLDER_INPUT_STYLE}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
          }
        />
        <SettingsRow
          label="Generate 1-link invite"
          control={
            <button
              type="button"
              style={STAKEHOLDER_PRIMARY_BTN_STYLE}
              data-testid="issue-stakeholder-invite-btn"
              onClick={() => void handleIssueInvite()}
            >
              Create 1-link invite
            </button>
          }
        />
        {issuedUrl ? (
          <SettingsRow
            label="Shareable invite URL"
            description={<code data-testid="issued-invite-url">{issuedUrl}</code>}
          />
        ) : null}
      </SettingsGroup>
    </div>
  );
}
