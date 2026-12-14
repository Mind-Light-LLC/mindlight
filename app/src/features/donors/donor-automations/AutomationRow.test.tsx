import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DonorAutomationRule } from '@api';
import { AutomationRow } from './AutomationRow';

const RULE: DonorAutomationRule = {
  id: 'rule-1',
  nonprofit_id: 'np-1',
  name: 'Thank first-time donors',
  trigger_kind: 'first_gift',
  trigger_config: { withinDays: 30 },
  action_kind: 'draft_thank_you',
  action_config: {},
  is_active: true,
  last_evaluated_at: '2026-08-04T00:00:00Z',
  fired_keys: [],
  created_by: 'profile-1',
  created_at: '2026-08-01T00:00:00Z',
  updated_at: '2026-08-01T00:00:00Z',
};

describe('AutomationRow', () => {
  it('renders the rule switch and states what Phil does alone versus what waits for approval', () => {
    const onToggle = vi.fn();
    render(<AutomationRow rule={RULE} matches={[]} onToggle={onToggle} onDelete={vi.fn()} />);
    const sw = screen.getByRole('switch', { name: 'Thank first-time donors' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByText(/Phil drafts alone; a person approves in Outreach before anything sends/i),
    ).toBeInTheDocument();
    fireEvent.click(sw);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
