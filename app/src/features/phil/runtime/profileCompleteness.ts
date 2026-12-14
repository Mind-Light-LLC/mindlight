export type ProfileCompletenessFieldKey =
  | 'mission'
  | 'ein'
  | 'location'
  | 'category'
  | 'logo'
  | 'website'
  | 'phone'
  | 'email'
  | 'map_pin'
  | 'focus_areas'
  | 'programs'
  | 'team'
  | 'financials';

export interface ProfileCompletenessField {
  key: ProfileCompletenessFieldKey;
  label: string;
  done: boolean;
  weight: number;
}

export interface ProfileCompletenessSignal {
  pct: number;
  fields: ProfileCompletenessField[];
  fieldsRemaining: ProfileCompletenessFieldKey[];
}

export interface NonprofitProfileRowForCompleteness {
  mission_statement?: string | null;
  description?: string | null;
  ein?: string | null;
  location?: string | null;
  category?: string | null;
  logo_url?: string | null;
  website_url?: string | null;
  phone?: string | null;
  contact_phone?: string | null;
  email?: string | null;
  contact_email?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  primary_beneficiaries?: string[] | null;
}

export interface ProfileCompletenessInput {
  nonprofit: NonprofitProfileRowForCompleteness | null;
  counts: {
    programs: number;
    team: number;
    financials: number;
  };
}

const FIELD_LABELS: Record<ProfileCompletenessFieldKey, string> = {
  mission: 'Mission statement',
  ein: 'EIN',
  location: 'Location',
  category: 'Category',
  logo: 'Logo',
  website: 'Website',
  phone: 'Phone',
  email: 'Email',
  map_pin: 'Map pin',
  focus_areas: 'Focus areas',
  programs: 'Programs',
  team: 'Team members',
  financials: 'Financials',
};

const FIELD_WEIGHTS: Record<ProfileCompletenessFieldKey, number> = {
  mission: 2,
  programs: 2,
  ein: 1.5,
  financials: 1.5,
  location: 1,
  category: 1,
  logo: 1,
  website: 1,
  email: 1,
  map_pin: 1,
  team: 1,
  phone: 0.5,
  focus_areas: 0.5,
};

const truthyString = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim().length > 0;

const truthyNumber = (value: number | null | undefined): boolean =>
  typeof value === 'number' && Number.isFinite(value);

const fieldDone = (
  nonprofit: NonprofitProfileRowForCompleteness | null,
  counts: ProfileCompletenessInput['counts'],
  key: ProfileCompletenessFieldKey,
): boolean => {
  switch (key) {
    case 'programs':
      return counts.programs > 0;
    case 'team':
      return counts.team > 1;
    case 'financials':
      return counts.financials > 0;
    case 'mission':
      return Boolean(
        nonprofit &&
        (truthyString(nonprofit.mission_statement) || truthyString(nonprofit.description)),
      );
    case 'ein':
      return Boolean(nonprofit && truthyString(nonprofit.ein));
    case 'location':
      return Boolean(nonprofit && truthyString(nonprofit.location));
    case 'category':
      return Boolean(nonprofit && truthyString(nonprofit.category));
    case 'logo':
      return Boolean(nonprofit && truthyString(nonprofit.logo_url));
    case 'website':
      return Boolean(nonprofit && truthyString(nonprofit.website_url));
    case 'phone':
      return Boolean(
        nonprofit && (truthyString(nonprofit.phone) || truthyString(nonprofit.contact_phone)),
      );
    case 'email':
      return Boolean(
        nonprofit && (truthyString(nonprofit.email) || truthyString(nonprofit.contact_email)),
      );
    case 'map_pin':
      return Boolean(
        nonprofit && truthyNumber(nonprofit.latitude) && truthyNumber(nonprofit.longitude),
      );
    case 'focus_areas':
      return Boolean(
        nonprofit &&
        Array.isArray(nonprofit.primary_beneficiaries) &&
        nonprofit.primary_beneficiaries.length > 0,
      );
    default:
      return false;
  }
};

const ORDERED_KEYS: ProfileCompletenessFieldKey[] = [
  'mission',
  'programs',
  'ein',
  'financials',
  'location',
  'category',
  'logo',
  'website',
  'email',
  'map_pin',
  'team',
  'phone',
  'focus_areas',
];

export function getProfileCompleteness(input: ProfileCompletenessInput): ProfileCompletenessSignal {
  const { nonprofit, counts } = input;

  const fields: ProfileCompletenessField[] = ORDERED_KEYS.map((key) => ({
    key,
    label: FIELD_LABELS[key],
    done: fieldDone(nonprofit, counts, key),
    weight: FIELD_WEIGHTS[key],
  }));

  const totalWeight = fields.reduce((sum, field) => sum + field.weight, 0);
  const doneWeight = fields.reduce((sum, field) => sum + (field.done ? field.weight : 0), 0);
  const pct = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0;

  const fieldsRemaining = fields
    .filter((field) => !field.done)
    .sort((a, b) => b.weight - a.weight)
    .map((field) => field.key);

  return { pct, fields, fieldsRemaining };
}
