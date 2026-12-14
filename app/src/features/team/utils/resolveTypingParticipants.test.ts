import { describe, it, expect } from 'vitest';
import { resolveTypingParticipants } from './resolveTypingParticipants';

const ana = {
  profile_id: 'user-ana',
  profiles: { full_name: 'Ana Reyes', avatar_url: 'https://cdn/ana.webp', email: 'ana@org.test' },
};

describe('resolveTypingParticipants', () => {
  it('gives a roster teammate their own photo', () => {
    const [p] = resolveTypingParticipants({
      typists: [{ userId: 'user-ana', name: 'Ana' }],
      team: [ana],
    });

    expect(p.avatarSrc).toBe('https://cdn/ana.webp');
    expect(p.name).toBe('Ana Reyes');
    expect(p.agent).toBeNull();
  });

  it('falls back to userProfiles when the typist is not on the roster (a DM with a non-member)', () => {
    const [p] = resolveTypingParticipants({
      typists: [{ userId: 'user-guest', name: 'Guest' }],
      team: [ana],
      userProfiles: { 'user-guest': { full_name: 'Sam Ito', avatar_url: 'https://cdn/sam.webp' } },
    });

    expect(p.avatarSrc).toBe('https://cdn/sam.webp');
    expect(p.name).toBe('Sam Ito');
  });

  it('always produces an avatar: an unknown typist gets initials, never a blank slot', () => {
    const [p] = resolveTypingParticipants({
      typists: [{ userId: 'user-unknown', name: 'Jo Park' }],
    });

    expect(p.avatarSrc).toBeTruthy();
    expect(p.name).toBe('Jo Park');
  });

  it('gives Phil his gold mark rather than a photo, and puts him after the humans', () => {
    const out = resolveTypingParticipants({
      typists: [{ userId: 'user-ana', name: 'Ana' }],
      philReplying: true,
      team: [ana],
    });

    expect(out.map((p) => p.name)).toEqual(['Ana Reyes', 'Phil']);
    expect(out[1].avatarSrc).toBeNull();
    expect(out[1].agent).toEqual({ color: '#D4AF37', initial: 'P' });
  });

  it('omits Phil while he is not replying', () => {
    const out = resolveTypingParticipants({ typists: [], philReplying: false });
    expect(out).toEqual([]);
  });

  it('keys two teammates who share a display name separately', () => {
    const out = resolveTypingParticipants({
      typists: [
        { userId: 'user-a', name: 'Alex' },
        { userId: 'user-b', name: 'Alex' },
      ],
    });

    expect(out).toHaveLength(2);
    expect(new Set(out.map((p) => p.id)).size).toBe(2);
  });
});
