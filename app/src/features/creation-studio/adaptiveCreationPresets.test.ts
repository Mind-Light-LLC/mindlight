import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_CREATION_PRESETS,
  synthesizeDonorEmailDraft,
  synthesizeEventDraft,
} from './adaptiveCreationPresets';

describe('adaptiveCreationPresets', () => {
  it('defines three intent choices for events, grants, and donor emails', () => {
    expect(ADAPTIVE_CREATION_PRESETS.event.choices).toHaveLength(3);
    expect(ADAPTIVE_CREATION_PRESETS.grant.choices).toHaveLength(3);
    expect(ADAPTIVE_CREATION_PRESETS.donor_email.choices).toHaveLength(3);
  });

  it('synthesizes grounded event drafts for fundraiser, community, and workshop choices', () => {
    expect(synthesizeEventDraft('fundraiser', 'Harvest Table').kind).toBe('gala');
    expect(synthesizeEventDraft('community', 'Harvest Table').kind).toBe('volunteer');
    expect(synthesizeEventDraft('workshop', 'Harvest Table').kind).toBe('workshop');
  });

  it('synthesizes donor email drafts with merge fields and provenance', () => {
    const appeal = synthesizeDonorEmailDraft('appeal', 'Harvest Table');
    expect(appeal.body).toContain('{{first_name}}');
    expect(appeal.provenance).toContain('Harvest Table');

    const impact = synthesizeDonorEmailDraft('impact', 'Harvest Table');
    expect(impact.subject).toContain('Thank you');
  });
});
