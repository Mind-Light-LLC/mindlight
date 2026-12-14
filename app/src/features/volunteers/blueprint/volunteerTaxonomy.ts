/**
 * The closed vocabularies a volunteer opportunity is described with: what kind
 * of work it is, the emoji that stands for it, and how often it repeats.
 *
 * PURE TS, and split out of `volunteerOpportunityDraftContract` so that file
 * stays inside the modularity budget. Data only: the contract owns validation,
 * and the composer owns presentation. Declared here rather than imported from
 * `components/wizard/constants`, which pulls lucide-react icon components in at
 * the top and so is not importable from a pure module.
 */
/** Closed volunteer-opportunity category taxonomy. */
export const VOLUNTEER_CATEGORY_OPTIONS = [
  'food_bank',
  'tutoring',
  'cleanup',
  'arts',
  'music',
  'construction',
  'healthcare',
  'childcare',
  'animals',
  'advocacy',
  'media',
  'logistics',
  'safety',
  'events',
  'outreach',
  'admin',
  'speaking',
  'general',
] as const;

export type VolunteerCategory = (typeof VOLUNTEER_CATEGORY_OPTIONS)[number];

export const VOLUNTEER_CATEGORY_LABELS: Record<VolunteerCategory, string> = {
  food_bank: 'Food Bank',
  tutoring: 'Tutoring / Mentoring',
  cleanup: 'Community Cleanup',
  arts: 'Arts & Culture',
  music: 'Music & Performance',
  construction: 'Build / Repair',
  healthcare: 'Healthcare',
  childcare: 'Childcare',
  animals: 'Animal Care',
  advocacy: 'Advocacy',
  media: 'Media / Photography',
  logistics: 'Logistics / Driving',
  safety: 'Safety & Security',
  events: 'Event Support',
  outreach: 'Community Outreach',
  admin: 'Administrative',
  speaking: 'Public Speaking',
  general: 'General',
};

/** The `icon` column stores an emoji; picking a category picks the default one. */
export const VOLUNTEER_CATEGORY_EMOJI: Record<VolunteerCategory, string> = {
  food_bank: '🍽️',
  tutoring: '📚',
  cleanup: '🌲',
  arts: '🎨',
  music: '🎵',
  construction: '🔨',
  healthcare: '🏥',
  childcare: '👶',
  animals: '🐾',
  advocacy: '⚖️',
  media: '📸',
  logistics: '🚚',
  safety: '🛡️',
  events: '✨',
  outreach: '🌍',
  admin: '🏢',
  speaking: '🎤',
  general: '🤝',
};

export const VOLUNTEER_RECURRENCE_OPTIONS = [
  'one_time',
  'weekly',
  'biweekly',
  'monthly',
  'ongoing',
] as const;

export type VolunteerRecurrence = (typeof VOLUNTEER_RECURRENCE_OPTIONS)[number];

export const VOLUNTEER_RECURRENCE_LABELS: Record<VolunteerRecurrence, string> = {
  one_time: 'One-Time',
  weekly: 'Weekly',
  biweekly: 'Bi-Weekly',
  monthly: 'Monthly',
  ongoing: 'Ongoing',
};
