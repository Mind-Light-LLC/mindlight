import React from 'react';
import { GlassButton } from '@components/ui/glass';
import {
  cashBalanceDate,
  formatCashBalance,
  type FinancialAccount,
} from '../../utils/cashAccountsModel';
import { accountDateLabel } from './helpers';

/**
 * The list row reads `created_at` and `updated_at` straight off the
 * `financial_accounts` row (`listFinancialAccounts` selects every column) for
 * the provenance line and the revision an edit or archive must carry. The
 * shared `FinancialAccount` model does not name them, so they are widened here.
 */
export type CashAccountRow = FinancialAccount & {
  created_at?: string | null;
  updated_at?: string | null;
};

interface Props {
  accounts: CashAccountRow[];
  onEdit: (account: CashAccountRow) => void;
  onArchive: (account: CashAccountRow) => void;
}

const isManual = (account: CashAccountRow): boolean => !account.plaid_account_id;

/**
 * "Manual balance, entered by hand on 2026-09-11" and never "synced": the row
 * has no column for who entered it, so the date is the whole provenance and no
 * name is invented. Adding the person is a migration, not a label.
 */
function provenance(account: CashAccountRow): string {
  if (!isManual(account)) return 'Bank-linked snapshot';
  const entered = cashBalanceDate(account.created_at);
  const updated = cashBalanceDate(account.updated_at);
  const parts = ['Manual balance'];
  if (entered) parts.push(`entered by hand on ${entered}`);
  if (updated && updated !== entered) parts.push(`corrected ${updated}`);
  return parts.join(', ');
}

export default function AccountList({ accounts, onEdit, onArchive }: Props) {
  const [confirming, setConfirming] = React.useState<string | null>(null);
  return (
    <>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {accounts.map((account) => (
          <li
            key={account.id}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '0.75rem',
              padding: '0.9rem 0',
              borderTop: '1px solid var(--ml-color-border-subtle)',
            }}
          >
            <div>
              <strong className="text-primary">{account.name}</strong>
              <div className="text-secondary text-sm">
                {[account.institution_name, account.account_type].filter(Boolean).join(' · ')}
              </div>
              <div className="text-secondary text-sm">
                {provenance(account)} · {accountDateLabel(account.as_of)}
              </div>
              {isManual(account) && (
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.45rem' }}>
                  {confirming === account.id ? (
                    <>
                      <span className="text-secondary text-sm" role="status">
                        Archive this account? It stops counting toward cash.
                      </span>
                      <GlassButton
                        tone="accent"
                        size="sm"
                        onClick={() => {
                          setConfirming(null);
                          onArchive(account);
                        }}
                      >
                        Archive
                      </GlassButton>
                      <GlassButton tone="clear" size="sm" onClick={() => setConfirming(null)}>
                        Keep
                      </GlassButton>
                    </>
                  ) : (
                    <>
                      <GlassButton
                        tone="clear"
                        size="sm"
                        onClick={() => onEdit(account)}
                        aria-label={`Correct ${account.name}`}
                      >
                        Correct
                      </GlassButton>
                      <GlassButton
                        tone="clear"
                        size="sm"
                        onClick={() => setConfirming(account.id)}
                        aria-label={`Archive ${account.name}`}
                      >
                        Archive
                      </GlassButton>
                    </>
                  )}
                </div>
              )}
            </div>
            <strong className="text-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatCashBalance(account.balance, account.currency ?? null)}
            </strong>
          </li>
        ))}
      </ul>
    </>
  );
}
