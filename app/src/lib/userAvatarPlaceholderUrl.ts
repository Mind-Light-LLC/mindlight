/**
 * Dicebear "initials" avatar when the user has no uploaded photo.
 * Matches dashboard sidebar styling (warm orange / gold).
 */
export const buildUserInitialsAvatarUrl = (seed: string): string => {
  const s = (seed || 'User').trim() || 'User';
  const params = new URLSearchParams({
    seed: s,
    chars: '2',
    fontSize: '42',
    /** Solid warm orange (Dicebear accepts comma-separated hex for gradients when supported) */
    backgroundColor: 'ea580c,f59e0b',
  });
  return `https://api.dicebear.com/7.x/initials/svg?${params.toString()}`;
};

export const resolveInitialsSeed = (args: {
  fullName?: string | null;
  metadataFullName?: string | null;
  email?: string | null;
}): string => {
  const a =
    (typeof args.fullName === 'string' && args.fullName.trim()) ||
    (typeof args.metadataFullName === 'string' && args.metadataFullName.trim()) ||
    (typeof args.email === 'string' && args.email.trim()) ||
    'User';
  return a;
};
