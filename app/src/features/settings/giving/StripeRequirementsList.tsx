import React from 'react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

export type StripeRequirementsListProps = {
  due: string[];
  pastDue: string[];
  deadline: string | null;
};

function formatDeadline(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

/** What Stripe still needs from the org, in plain language, past-due first. */
export function StripeRequirementsList({ due, pastDue, deadline }: StripeRequirementsListProps) {
  if (due.length === 0) return null;
  const by = formatDeadline(deadline);
  return (
    <div style={{ marginTop: '0.85rem' }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: T.ink }}>
        Stripe still needs{by ? ` (by ${by})` : ''}:
      </div>
      <ul
        aria-label="What Stripe still needs"
        style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', fontSize: '0.8rem', lineHeight: 1.6 }}
      >
        {due.map((item) => (
          <li key={item} style={{ color: pastDue.includes(item) ? T.danger : T.muted }}>
            {item}
            {pastDue.includes(item) ? ' (past due)' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
