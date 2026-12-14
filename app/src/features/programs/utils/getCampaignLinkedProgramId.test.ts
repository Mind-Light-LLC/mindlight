import { describe, expect, it } from 'vitest';
import { getCampaignLinkedProgramId } from './getCampaignLinkedProgramId';

describe('getCampaignLinkedProgramId', () => {
  it('should return linked_program_id when it is a non-empty string', () => {
    const campaign = {
      linked_program_id: '  prog-123  ',
      program_id: 'legacy-prog',
      program: { id: 'nested-prog' },
    };
    expect(getCampaignLinkedProgramId(campaign)).toBe('prog-123');
  });

  it('should fall back to program_id when linked_program_id is missing or empty', () => {
    const campaignWithMissingLinked = {
      program_id: '  legacy-prog  ',
      program: { id: 'nested-prog' },
    };
    expect(getCampaignLinkedProgramId(campaignWithMissingLinked)).toBe('legacy-prog');

    const campaignWithEmptyLinked = {
      linked_program_id: '   ',
      program_id: 'legacy-prog',
    };
    expect(getCampaignLinkedProgramId(campaignWithEmptyLinked)).toBe('legacy-prog');
  });

  it('should fall back to nested program.id when both top-level IDs are missing or empty', () => {
    const campaign = {
      linked_program_id: '',
      program_id: '   ',
      program: { id: '  nested-prog  ' },
    };
    expect(getCampaignLinkedProgramId(campaign)).toBe('nested-prog');
  });

  it('should return null when no program reference is found or references are invalid', () => {
    expect(getCampaignLinkedProgramId({})).toBeNull();
    expect(getCampaignLinkedProgramId({ linked_program_id: 123 as any })).toBeNull();
    expect(getCampaignLinkedProgramId({ program_id: {} as any })).toBeNull();
    expect(getCampaignLinkedProgramId({ program: 'not-an-object' })).toBeNull();
    expect(getCampaignLinkedProgramId({ program: { id: 123 } })).toBeNull();
  });
});
