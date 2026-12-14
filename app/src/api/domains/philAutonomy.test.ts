import { describe, expect, it } from 'vitest';
import { autonomyRequiresApproval } from './philAutonomy';

/**
 * autonomyRequiresApproval gates whether a write action still needs human
 * approval under a given autonomy level. High-risk actions (donor PII, grant
 * submissions, financials, and anything unclassified) ALWAYS require approval.
 */
describe('autonomyRequiresApproval', () => {
  const HIGH = [
    'donor-add',
    'grant-create',
    'sid-expense-intake',
    'sid-vendor-add',
    'sid-overhead-setup',
  ];

  it('always gates high-risk actions at every level', () => {
    for (const action of HIGH) {
      expect(autonomyRequiresApproval(action, 'ask')).toBe(true);
      expect(autonomyRequiresApproval(action, 'safe')).toBe(true);
      expect(autonomyRequiresApproval(action, 'full')).toBe(true);
    }
  });

  it('treats an unclassified write as high-risk (fail-safe)', () => {
    expect(autonomyRequiresApproval('some-future-write', 'full')).toBe(true);
  });

  it("'ask' gates every write", () => {
    expect(autonomyRequiresApproval('event-create', 'ask')).toBe(true);
    expect(autonomyRequiresApproval('team-invite', 'ask')).toBe(true);
  });

  it("'safe' drafts every write while LOW_RISK is empty", () => {
    // Group B/C (2026-08-24): the four former low-risk actions are medium, so
    // `safe` currently auto-runs nothing. That is the honest product state.
    expect(autonomyRequiresApproval('event-create', 'safe')).toBe(true);
    expect(autonomyRequiresApproval('program-create', 'safe')).toBe(true);
    expect(autonomyRequiresApproval('volunteer-opportunity-create', 'safe')).toBe(true);
    expect(autonomyRequiresApproval('member-task-assign', 'safe')).toBe(true);
    expect(autonomyRequiresApproval('team-invite', 'safe')).toBe(true);
    expect(autonomyRequiresApproval('campaign-create', 'safe')).toBe(true);
  });

  it("'full' auto-runs medium (and any future low) but still gates high", () => {
    expect(autonomyRequiresApproval('event-create', 'full')).toBe(false);
    expect(autonomyRequiresApproval('program-create', 'full')).toBe(false);
    expect(autonomyRequiresApproval('volunteer-opportunity-create', 'full')).toBe(false);
    expect(autonomyRequiresApproval('member-task-assign', 'full')).toBe(false);
    expect(autonomyRequiresApproval('team-invite', 'full')).toBe(false);
    expect(autonomyRequiresApproval('campaign-create', 'full')).toBe(false);
    expect(autonomyRequiresApproval('donor-add', 'full')).toBe(true);
  });
});
