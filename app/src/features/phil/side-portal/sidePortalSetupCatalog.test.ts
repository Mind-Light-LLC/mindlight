import { describe, expect, it } from 'vitest';
import {
  SIDE_PORTAL_SETUP_CATALOG,
  buildDirectedSetupDonorDraft,
  buildDirectedSetupDonorMessages,
  buildSidePortalSetupPreview,
  defaultSetupValues,
  extractVerifiedWorkspaceDonors,
  parseDollarAmount,
  resolveWorkspaceSetupSpec,
} from './sidePortalModel';

describe('sidePortalSetupCatalog', () => {
  it('parses formatted dollar choices and avoids inflated demo grant or household placeholders', () => {
    expect(parseDollarAmount('$50,000', 100)).toBe(50000);
    expect(parseDollarAmount('', 25000)).toBe(25000);

    const serialized = JSON.stringify(SIDE_PORTAL_SETUP_CATALOG);
    expect(serialized).not.toContain('$485,000');
    expect(serialized).not.toContain('$750,000');
    expect(serialized).not.toContain('200 Households');
    expect(serialized).not.toContain('250 Households');
  });

  it('builds live previews across all six cross-workspace setup kinds', () => {
    for (const kind of Object.keys(SIDE_PORTAL_SETUP_CATALOG) as Array<
      keyof typeof SIDE_PORTAL_SETUP_CATALOG
    >) {
      const vals = defaultSetupValues(kind);
      const preview = buildSidePortalSetupPreview(kind, vals, 40000, {
        orgName: 'All Peoples Community Center',
      });
      expect(preview.headline.length).toBeGreaterThan(0);
      expect(preview.eyebrow).toContain('All Peoples Community Center');
      expect(preview.citations.length).toBeGreaterThan(0);
    }
  });

  it('derives org-proportional choices and directed 1:1 donor messages from workspace records', () => {
    const ctx = {
      orgName: 'All Peoples Community Center',
      annualBudget: 600_000,
      currentGoalBaseline: 120_000,
      rsvpCount: 32,
      volunteerCount: 18,
      signerName: 'Brandy Muniz',
      signerRole: 'Executive Director',
      team: [
        { full_name: 'Elena Morales', role: 'board_treasurer' },
        { profiles: { full_name: 'Marcus Chen' }, role: 'board_chair' },
      ],
      donations: [
        {
          donor_name: 'Maya Lin',
          donor_email: 'maya@example.org',
          amount: 900,
          campaign: 'Youth Arts',
        },
        {
          donor_name: 'Maya Lin',
          donor_email: 'MAYA@example.org',
          amount: 600,
          campaign: 'Youth Arts',
        },
        { name: 'Jordan Patel', email: 'jordan@example.org', amount: 300 },
        { donor_name: 'No Email', donor_email: 'invalid-email', amount: 50 },
      ],
    };

    const donors = extractVerifiedWorkspaceDonors(ctx.donations);
    expect(donors).toHaveLength(2);
    expect(donors[0]).toMatchObject({
      name: 'Maya Lin',
      email: 'maya@example.org',
      totalGiven: 1500,
      giftCount: 2,
      campaigns: ['Youth Arts'],
    });

    const goalSpec = resolveWorkspaceSetupSpec('goal', ctx);
    expect(goalSpec.fields[1]?.choices).toEqual(['$150,000', '$200,000', '$250,000']);

    const grantSpec = resolveWorkspaceSetupSpec('grant', ctx);
    expect(grantSpec.fields[0]?.choices).toEqual(['$60,000', '$125,000', '$225,000']);
    expect(grantSpec.fields[1]?.choices[0]).toContain('Brandy Muniz');

    const donorSpec = resolveWorkspaceSetupSpec('donor_email', ctx);
    expect(donorSpec.fields[0]?.choices).toEqual([
      'Maya Lin (maya@example.org)',
      'Jordan Patel (jordan@example.org)',
      'Recurring Supporters (1)',
    ]);

    const programSpec = resolveWorkspaceSetupSpec('program', ctx);
    expect(programSpec.fields[0]?.choices[1]).toBe('50 Participants');

    const campaignSpec = resolveWorkspaceSetupSpec('campaign', ctx);
    expect(campaignSpec.fields[0]?.choices).toEqual(['$5,000', '$10,000', '$25,000']);

    const singleBatch = buildDirectedSetupDonorMessages('Maya Lin (maya@example.org)', '', ctx);
    expect(singleBatch.messages).toHaveLength(1);
    expect(singleBatch.messages[0]?.body).toContain('Dear Maya,');
    expect(singleBatch.messages[0]?.body).toContain('$1,500');
    expect(singleBatch.messages[0]?.body).toContain('Youth Arts');
    expect(singleBatch.messages[0]?.body).toContain('Brandy Muniz');

    const groupDraft = buildDirectedSetupDonorDraft(
      'All Verified Donors (2)',
      'Fall Gratitude Note',
      ['Donors Gift Ledger'],
      ctx,
    );
    expect(groupDraft.kind).toBe('segment_mailer');
    expect(groupDraft.recipients).toHaveLength(2);

    const preview = buildSidePortalSetupPreview(
      'donor_email',
      { segment: 'Maya Lin (maya@example.org)', schedule: 'Hold in Drafts' },
      0,
      ctx,
    );
    expect(preview.headline).toBe('Personal Stewardship Note to Maya Lin');
  });
});
