import { describe, expect, it } from 'vitest';
import {
  buildEntityCardFromEventDraft,
  buildEntityCardFromPhilWorkOutput,
  buildEntityCardFromProgramDraft,
} from './philEntityCardFromEventDraft';

describe('buildEntityCardFromEventDraft', () => {
  it('returns null for empty input', () => {
    expect(buildEntityCardFromEventDraft(null)).toBeNull();
    expect(buildEntityCardFromEventDraft(undefined)).toBeNull();
    expect(buildEntityCardFromEventDraft({})).toBeNull();
  });

  it('maps a saved shell to an entity card', () => {
    const card = buildEntityCardFromEventDraft({
      title: 'Spring Gala',
      shellCreated: true,
      eventId: 'evt-123',
      startDate: '2026-05-01',
      venueName: 'Town Hall',
    });
    expect(card).toEqual({
      type: 'event',
      id: 'evt-123',
      title: 'Spring Gala',
      status: 'draft in workspace',
      date: '2026-05-01',
      location: 'Town Hall',
    });
  });
});

describe('buildEntityCardFromProgramDraft', () => {
  it('maps a saved program shell', () => {
    const card = buildEntityCardFromProgramDraft({
      name: 'After-school STEM',
      shellCreated: true,
      programId: 'prg-9',
      status: 'planning',
    });
    expect(card).toEqual({
      type: 'program',
      id: 'prg-9',
      title: 'After-school STEM',
      status: 'planning in workspace',
    });
  });
});

describe('buildEntityCardFromPhilWorkOutput', () => {
  it('prefers a persisted event over a program draft', () => {
    expect(
      buildEntityCardFromPhilWorkOutput({
        eventDraft: { title: 'Gala', shellCreated: true, eventId: 'e1' },
        programDraft: { name: 'STEM', shellCreated: true, programId: 'p1' },
      }),
    ).toMatchObject({ type: 'event', id: 'e1' });
  });

  it('falls back to program when event is not persisted', () => {
    expect(
      buildEntityCardFromPhilWorkOutput({
        eventDraft: { title: 'Gala', shellCreated: false },
        programDraft: { name: 'STEM', shellCreated: true, programId: 'p1' },
      }),
    ).toMatchObject({ type: 'program', id: 'p1' });
  });
});
