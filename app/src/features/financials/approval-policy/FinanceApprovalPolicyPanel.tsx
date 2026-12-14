import React, { useId, useState } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { CurrencySelect } from '@components/ui/CurrencySelect';
import CustomSelect from '@components/ui/CustomSelect';
import type { FinanceApprovalEntityType, FinanceApprovalPolicy } from '@api/domains/approvals';
import { formatPolicyThreshold, type PolicyFields, type PolicyScope } from './financePolicyModel';
import { useFinanceApprovalPolicy } from './useFinanceApprovalPolicy';
import { policyStyles as styles } from './policyStyles';

function RuleForm({
  policy,
  disabled,
  saving,
  onSave,
}: {
  policy: FinanceApprovalPolicy;
  disabled: boolean;
  saving: boolean;
  onSave: (fields: PolicyFields) => Promise<void>;
}) {
  const id = useId();
  const [fields, setFields] = useState<PolicyFields>({
    currency: policy.currency ?? '',
    threshold: formatPolicyThreshold(policy.threshold_minor_units),
    approvers: String(policy.required_approvals),
  });
  const set = (key: keyof PolicyFields, value: string) =>
    setFields((previous) => ({ ...previous, [key]: value }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(fields);
      }}
      style={styles.stack}
    >
      <fieldset disabled={disabled} style={{ ...styles.stack, border: 0, padding: 0, margin: 0 }}>
        <label htmlFor={`${id}-currency`}>
          Currency
          <CurrencySelect
            id={`${id}-currency`}
            aria-label="Currency"
            value={fields.currency}
            disabled={disabled}
            onChange={(currency) => set('currency', currency)}
          />
        </label>
        <label htmlFor={`${id}-threshold`}>
          Threshold
          <input
            id={`${id}-threshold`}
            value={fields.threshold}
            onChange={(event) => set('threshold', event.target.value)}
            required
            inputMode="decimal"
            maxLength={32}
            autoComplete="off"
            style={styles.input}
            aria-describedby={`${id}-amount-help`}
          />
        </label>
        <p id={`${id}-amount-help`} style={{ margin: 0 }}>
          Use up to two decimal places. The exact amount is kept for every currency.
        </p>
        <label htmlFor={`${id}-approvers`}>
          Distinct approvers
          <CustomSelect
            id={`${id}-approvers`}
            aria-label="Distinct approvers"
            disabled={disabled}
            value={fields.approvers}
            onChange={(event) => set('approvers', event.target.value)}
            style={{ ...styles.input, display: 'flex' }}
          >
            {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
              <option key={count} value={String(count)}>
                {count}
              </option>
            ))}
          </CustomSelect>
        </label>
      </fieldset>
      <button type="submit" disabled={disabled} style={styles.button}>
        {saving ? 'Saving rule...' : 'Save rule'}
      </button>
    </form>
  );
}

function PolicyEditor({ scope }: { scope: PolicyScope }) {
  const { access, status, error, validationError, receipt, reload, save } =
    useFinanceApprovalPolicy(scope);
  const policy = access?.policy;
  const disabled = status !== 'ready' || Boolean(error) || access?.canManage !== true;
  return (
    <div style={styles.stack}>
      {status === 'loading' && <p role="status">Loading approval rule...</p>}
      {receipt && (
        <p role="status" style={styles.receipt}>
          {receipt.unchanged ? 'Rule unchanged at policy revision ' : 'Saved policy revision '}
          {receipt.policy.policy_revision}.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {validationError && <p role="alert">{validationError}</p>}
      {policy && (
        <>
          <section aria-label="Saved approval rule">
            <h3 style={{ margin: '0 0 0.5rem' }}>
              {policy.policy_revision === 0 ? 'No custom rule' : 'Saved rule'}
            </h3>
            {policy.policy_revision === 0 ? (
              <p>One human approval is required. No currency has been configured.</p>
            ) : (
              <>
                <p>
                  At or above {policy.currency}{' '}
                  {formatPolicyThreshold(policy.threshold_minor_units)}, require{' '}
                  {policy.required_approvals} distinct{' '}
                  {policy.required_approvals === 1 ? 'approver' : 'approvers'}.
                </p>
                <p>
                  Below this threshold, one human approval is required. The rule uses only its
                  recorded currency.
                </p>
              </>
            )}
            <p>Policy revision {policy.policy_revision}</p>
          </section>
          {access?.canManage === false && <p>Your finance access allows viewing this rule only.</p>}
          {access?.canManage === null && (
            <p role="status">
              Management permission is unavailable. Reload the rule to check access.
            </p>
          )}
          <RuleForm
            key={`${policy.policy_revision}:${policy.policy_hash}`}
            policy={policy}
            disabled={disabled}
            saving={status === 'saving'}
            onSave={save}
          />
        </>
      )}
      <button
        type="button"
        disabled={status === 'saving'}
        style={styles.button}
        onClick={() => void reload()}
      >
        Reload rule
      </button>
    </div>
  );
}

export default function FinanceApprovalPolicyPanel({ nonprofitId }: { nonprofitId: string }) {
  const { user, loading }: { user: { id?: string } | null; loading?: boolean } = useAuth();
  const [entityType, setEntityType] = useState<FinanceApprovalEntityType>('invoice');
  const selector = useId();
  if (loading) return <p role="status">Checking your session...</p>;
  if (!user?.id) return <p>Sign in to load approval rules.</p>;
  return (
    <div style={styles.stack}>
      <label htmlFor={selector}>
        Record type
        <CustomSelect
          id={selector}
          aria-label="Record type"
          value={entityType}
          onChange={(event) =>
            setEntityType(event.target.value === 'expense_request' ? 'expense_request' : 'invoice')
          }
          style={{ ...styles.input, display: 'flex' }}
        >
          <option value="invoice">Invoices</option>
          <option value="expense_request">Expense requests</option>
        </CustomSelect>
      </label>
      <PolicyEditor
        key={`${nonprofitId}:${user.id}:${entityType}`}
        scope={{ nonprofitId, entityType }}
      />
    </div>
  );
}
