/**
 * What survives of the composer's presets after dates, times, prices and
 * capacities became sliders and pickers: the event KINDS, which are still the
 * one tap that seeds a savable event, and the admission vocabulary, which has to
 * match a database CHECK constraint.
 */
import { describe, expect, it } from 'vitest';

import { ADMISSION_OPTIONS, EVENT_KINDS } from './eventPresets';

describe('event kinds', () => {
  it('every kind seeds enough to save without typing anything else', () => {
    for (const kind of EVENT_KINDS) {
      expect(kind.suggestedTitle.trim().length).toBeGreaterThan(0);
      expect(kind.suggestedDescription.trim().length).toBeGreaterThan(0);
      expect(kind.cover).toMatch(/^https:\/\//);
    }
  });

  it('only proposes admission models the DB constraint permits', () => {
    // nonprofit_events_event_type_check
    const permitted = ['free', 'paid', 'donation_suggested'];
    for (const kind of EVENT_KINDS) {
      expect(permitted).toContain(kind.defaultEventType);
    }
    for (const option of ADMISSION_OPTIONS) {
      expect(permitted).toContain(option.id);
    }
  });
});
