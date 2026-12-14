import { describe, expect, it } from 'vitest';
import { ROLE_DOOR_KINDS } from '@api';
import { buildCreateAccountSearchString, hasExplicitDoor } from './accountTypeDoor';
import {
  PARTICIPATION_KEYS,
  parseParticipationPreset,
  participationFromPreset,
} from './participationPreset';
import { RELATIONSHIP_CHOICES } from './relationshipChoices';

describe('relationship choices', () => {
  it('map to an existing role door, so no new principal kind is needed', () => {
    for (const choice of RELATIONSHIP_CHOICES) {
      expect(ROLE_DOOR_KINDS).toContain(choice.door);
    }
  });

  it('reach every one of the six doors', () => {
    const reached = new Set(RELATIONSHIP_CHOICES.map((choice) => choice.door));
    expect([...reached].sort()).toEqual([...ROLE_DOOR_KINDS].sort());
  });

  it('send "I volunteer" to the donor door with volunteer chosen', () => {
    const volunteer = RELATIONSHIP_CHOICES.find((choice) => choice.key === 'volunteer');
    expect(volunteer).toMatchObject({ door: 'donor', participation: 'volunteer' });
  });

  it('use no em dashes in copy', () => {
    for (const choice of RELATIONSHIP_CHOICES) {
      expect(`${choice.title} ${choice.blurb}`).not.toContain('—');
    }
  });
});

describe('participation presets', () => {
  it('turn each preset into the matching ticks', () => {
    expect(participationFromPreset('give')).toEqual({ donor: true, volunteer: false });
    expect(participationFromPreset('volunteer')).toEqual({ donor: false, volunteer: true });
    expect(participationFromPreset('both')).toEqual({ donor: true, volunteer: true });
  });

  it('default to giving when nothing was said', () => {
    expect(participationFromPreset(null)).toEqual({ donor: true, volunteer: false });
  });

  it('ignore anything that is not a known preset', () => {
    expect(parseParticipationPreset('Volunteer')).toBe('volunteer');
    expect(parseParticipationPreset('admin')).toBeNull();
    expect(parseParticipationPreset(null)).toBeNull();
  });

  it('keep the stored keys to give and volunteer only', () => {
    expect(PARTICIPATION_KEYS).toEqual(['donor', 'volunteer']);
  });
});

describe('create-account links', () => {
  it('carry the participation preset as ?as=', () => {
    const search = buildCreateAccountSearchString({ door: 'donor', participation: 'volunteer' });
    const params = new URLSearchParams(search);
    expect(params.get('type')).toBe('donor');
    expect(params.get('as')).toBe('volunteer');
  });

  it('omit ?as= when there is no preset', () => {
    expect(buildCreateAccountSearchString({ door: 'board' })).toBe('?type=board');
  });

  it('treat a named door or invite as explicit, and a bare page as not', () => {
    expect(hasExplicitDoor(new URLSearchParams('type=board'))).toBe(true);
    expect(hasExplicitDoor(new URLSearchParams('invite=abc'))).toBe(true);
    expect(hasExplicitDoor(new URLSearchParams(''))).toBe(false);
    expect(hasExplicitDoor(new URLSearchParams('as=volunteer'))).toBe(false);
  });
});
