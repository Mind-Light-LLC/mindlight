export const getPhilDayPart = (date = new Date()) => {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
};

export const getLocalDayStamp = (date = new Date()) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const extractFirstName = (value?: string | null) => {
  const normalized = (value || '').trim();
  if (!normalized) return null;
  return normalized.split(/\s+/)[0] || null;
};

export const resolvePhilDisplayName = ({
  userProfile,
  profile,
  user,
}: {
  userProfile?: any;
  profile?: any;
  user?: any;
}) => {
  const candidates = [
    userProfile?.display_name,
    profile?.full_name,
    user?.user_metadata?.full_name,
    user?.user_metadata?.name,
    user?.email?.split('@')[0],
  ];
  const fullName = candidates.find(Boolean) || 'there';
  return {
    fullName,
    firstName: extractFirstName(fullName) || fullName,
  };
};

export const buildPhilGreeting = ({
  userProfile,
  profile,
  user,
  mode = 'daily',
  now = new Date(),
}: {
  userProfile?: any;
  profile?: any;
  user?: any;
  mode?: 'daily' | 'reentry';
  now?: Date;
}) => {
  const { firstName } = resolvePhilDisplayName({ userProfile, profile, user });
  const dayPart = getPhilDayPart(now);

  if (mode === 'reentry') {
    return {
      dayPart,
      variantKey: 'reentry-neutral',
      /** Avoid “Phil here again…” / “before you log off” — keep the empty composer usable without chatty filler. */
      content: 'What would you like to work on?',
    };
  }

  const salutation =
    dayPart === 'morning'
      ? 'Good morning'
      : dayPart === 'afternoon'
        ? 'Good afternoon'
        : 'Good evening';

  /**
   * No self-intro (“Phil here with …’s nonprofit operations”) and no small-talk
   * check-ins (“How has the morning treated you?”) — the opener goes straight
   * to work.
   */
  return {
    dayPart,
    variantKey: 'daily-direct',
    content: `${salutation}, ${firstName}. What would you like to work on?`,
  };
};

export const shouldUseDailyGreeting = ({
  memberContext,
  now = new Date(),
}: {
  memberContext?: any;
  now?: Date;
}) => {
  const today = getLocalDayStamp(now);
  return memberContext?.last_daily_greeting_on !== today;
};
