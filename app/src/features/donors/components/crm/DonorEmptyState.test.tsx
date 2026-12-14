import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DonorEmptyState from './DonorEmptyState';

/**
 * These assertions are about HONESTY, not wording, which is why they are
 * negative as often as positive.
 *
 * This card is the first promise a fundraiser reads, and they read it while
 * deciding whether to hand us their donor file. It used to say we would
 * "auto-enrich each donor with giving history, segmentation, and AI-generated
 * briefs". Segments are built by hand in the segment builder, a brief is
 * generated one donor at a time on click, and giving history is read out of
 * their file rather than added to it. Nothing automatic happened at all.
 *
 * So the banned phrasings below are pinned. If someone reintroduces "auto" over
 * a surface that is still on-demand, this fails and names the reason instead of
 * leaving it to be discovered by a customer who already uploaded.
 */
describe('DonorEmptyState', () => {
  const copy = () => {
    const { container } = render(<DonorEmptyState onImportCSV={vi.fn()} />);
    return container.textContent?.replace(/\s+/g, ' ') ?? '';
  };

  it('claims nothing automatic about enrichment, segments or briefs', () => {
    const text = copy().toLowerCase();
    expect(text).not.toContain('auto-enrich');
    expect(text).not.toContain('auto enrich');
    // "AI-generated briefs" as an import outcome. Briefs exist, but only
    // one donor at a time from DonorBriefGenerator, never as part of import.
    expect(text).not.toContain('ai-generated');
  });

  it('states only what the import itself does', () => {
    const text = copy();
    // One record per person, joined across the file's email columns.
    // Backed by contactResolver.ts and the crm_contacts lookup-then-update
    // in finance-orchestrator, which matches alternate_emails as well.
    expect(text).toContain('one record per person');
    expect(text).toContain('every email address in the file');
  });

  it('does not promise gift-level idempotency, which depends on an unproven index', () => {
    // importKey.ts derives stable keys, but the conflict target only resolves
    // once idx_donations_source_external_unique (20260820200024) is live on
    // prod, and migrations are applied by hand. The person-level claim above
    // needs no index. See the header note in DonorEmptyState.tsx.
    const text = copy().toLowerCase();
    expect(text).not.toContain('duplicate gift');
    expect(text).not.toContain('update those gifts');
  });

  it('names segments and briefs as later work rather than import output', () => {
    const text = copy();
    expect(text).toContain('Once they are in');
  });

  it('points at the whole export, since the mapping step reads far more than five columns', () => {
    const text = copy();
    // MAPPING_FIELDS carries address, phone, constituent id, fund, appeal and
    // tribute. The old tip listed five headers, which invites an org to trim
    // its export down and lose the mailing address it needs for appeals.
    expect(text).toContain('whole export');
    expect(text).toContain('constituent ID');
    expect(text).toContain('appeal');
  });

  it('fires the import callback from the primary action', async () => {
    const onImportCSV = vi.fn();
    render(<DonorEmptyState onImportCSV={onImportCSV} />);
    screen.getByRole('button', { name: /import donor list/i }).click();
    expect(onImportCSV).toHaveBeenCalledTimes(1);
  });

  it('hides the data-source action when no handler is wired', () => {
    render(<DonorEmptyState onImportCSV={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /connect a data source/i })).toBeNull();
  });
});
