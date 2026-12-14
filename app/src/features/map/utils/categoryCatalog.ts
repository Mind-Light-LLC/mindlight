import {
  Building,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Leaf,
  Megaphone,
  Palette,
  PawPrint,
  Sparkles,
  TreePine,
  Users,
  Wheat,
  type LucideIcon,
  Medal,
} from 'lucide-react';
import { CATEGORY_COLORS } from '@utils/mapUtils';

/**
 * Phase 10 — single source of truth for every category that surfaces in the discovery
 * map UI. The sidebar's "Explore by Cause" list, the floating search chips, the marker
 * ring colors, and the legend in the sidebar footer ALL read from this catalog so we
 * have one consistent visual language across the experience.
 *
 * Color values intentionally match the existing `CATEGORY_COLORS` in `@utils/mapUtils`
 * so we don't introduce drift between the legacy donor map and the new feature.
 */
export interface DiscoveryCategoryEntry {
  /** Canonical id used as both the filter value and React key. */
  id: string;
  /** Human-readable label. */
  label: string;
  /** Hex color shared by sidebar icon, chip pill, marker ring, and legend swatch. */
  color: string;
  /** Lucide icon used in the sidebar list and the legend. */
  icon: LucideIcon;
  /**
   * Optional alias list. Categories on real nonprofit records sometimes use slightly different
   * phrasings (e.g. "Health" vs "Health & Wellness"), and the data-layer connectors emit the
   * universal ICNPO group labels. Aliases collapse all of them to one catalog entry for filter
   * and color lookup, so an org whose category is an ICNPO label still resolves a marker color.
   */
  aliases?: string[];
}

export const DISCOVERY_CATEGORY_CATALOG: DiscoveryCategoryEntry[] = [
  {
    id: 'Community Services',
    label: 'Community Services',
    color: CATEGORY_COLORS['Community Services'],
    icon: HandHeart,
    aliases: [
      'Human Services',
      'Community',
      'Senior Services',
      'Social Services',
      'Food',
      'Public Safety & Disaster Relief',
      'Housing & Shelter',
    ],
  },
  {
    id: 'Education',
    label: 'Education',
    color: CATEGORY_COLORS['Education'],
    icon: GraduationCap,
    aliases: [
      'Youth Mentorship',
      'Education and Research',
      'Science & Technology',
      'Social Science Research',
    ],
  },
  {
    id: 'Youth Development',
    label: 'Youth Development',
    color: CATEGORY_COLORS['Youth Development'],
    icon: Users,
    aliases: ['Youth', 'Youth Programs'],
  },
  {
    id: 'Sports & Recreation',
    label: 'Sports & Recreation',
    color: CATEGORY_COLORS['Sports & Recreation'],
    icon: Medal,
    aliases: ['Recreation & Sports', 'Recreation', 'Sports'],
  },
  {
    id: 'Health & Wellness',
    label: 'Health & Wellness',
    color: CATEGORY_COLORS['Health & Wellness'],
    icon: HeartPulse,
    aliases: [
      'Health',
      'Healthcare',
      'Mental Health & Crisis Intervention',
      'Diseases & Medical Disciplines',
      'Medical Research',
    ],
  },
  {
    id: 'Environment',
    label: 'Environment',
    color: CATEGORY_COLORS['Environment'],
    icon: Leaf,
    aliases: ['Conservation', 'Sustainability', 'Environmental Quality'],
  },
  {
    id: 'Animal Welfare',
    label: 'Animal Welfare',
    color: CATEGORY_COLORS['Animal Welfare'],
    icon: PawPrint,
    aliases: ['Animal-Related', 'Animals'],
  },
  {
    id: 'Arts & Culture',
    label: 'Arts & Culture',
    color: CATEGORY_COLORS['Arts & Culture'],
    icon: Palette,
    aliases: ['Culture and Recreation', 'Arts'],
  },
  {
    id: 'International',
    label: 'International',
    color: CATEGORY_COLORS['International'],
    icon: TreePine,
    aliases: ['International Affairs'],
  },
  {
    id: 'Community Engagement',
    label: 'Community Engagement',
    color: CATEGORY_COLORS['Community Engagement'],
    icon: Megaphone,
    aliases: [
      'Community Development',
      'Philanthropic Intermediaries and Voluntarism Promotion',
      'Philanthropy & Grantmaking',
      'Community Improvement',
      'Nonprofit Services',
      'Public & Societal Benefit',
      'Mutual & Membership Benefit',
    ],
  },
  {
    id: 'Civil Rights',
    label: 'Civil Rights',
    color: CATEGORY_COLORS['Civil Rights'],
    icon: Users,
    aliases: ['Law and Advocacy', 'Civil Rights & Social Action', 'Crime & Legal-Related'],
  },
  {
    id: 'Economic Empowerment',
    label: 'Economic Empowerment',
    color: CATEGORY_COLORS['Economic Empowerment'],
    icon: Wheat,
    aliases: [
      'Development and Housing',
      'Business and Professional Associations and Unions',
      'Employment',
    ],
  },
  {
    id: 'Religion',
    label: 'Religion',
    color: CATEGORY_COLORS['Religion'],
    icon: Building,
    aliases: ['Religion-Related'],
  },
  {
    id: 'Mind Light Film',
    label: 'Mind Light Film',
    color: CATEGORY_COLORS['Mind Light Film'],
    icon: Sparkles,
  },
];

/** Fallback color when a category isn't in the catalog (matches mapUtils.getMarkerColor). */
export const DISCOVERY_CATEGORY_FALLBACK_COLOR = '#7EB5A6';

/** Look up a catalog entry by id or alias. */
export function getCategoryEntry(
  category: string | null | undefined,
): DiscoveryCategoryEntry | undefined {
  if (!category) return undefined;
  const primary = category.split(',')[0]?.trim() ?? '';
  if (!primary) return undefined;
  return DISCOVERY_CATEGORY_CATALOG.find(
    (entry) =>
      entry.id.toLowerCase() === primary.toLowerCase() ||
      entry.aliases?.some((alias) => alias.toLowerCase() === primary.toLowerCase()),
  );
}

/** Returns the color for a category, falling back to the discovery default. */
export function getDiscoveryCategoryColor(category: string | null | undefined): string {
  return getCategoryEntry(category)?.color ?? DISCOVERY_CATEGORY_FALLBACK_COLOR;
}

/** Returns a consistent "primary category" string for a nonprofit record (first segment). */
export function getPrimaryCategory(category: string | null | undefined): string | undefined {
  if (!category) return undefined;
  return category.split(',')[0]?.trim() || undefined;
}
