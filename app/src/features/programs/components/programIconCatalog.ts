/**
 * The named glyph vocabulary a program can be marked with.
 *
 * WHY IDs. Inference picks a glyph from the program's name and category, which
 * is right most of the time and wrong in a way nobody could correct: the glyph
 * was a component chosen at render time, so there was nothing to store. Every
 * entry here has a stable string id, so "this one, not the inferred one" is a
 * value that survives a save.
 *
 * BREADTH IS THE POINT. The inference table grew out of the categories the
 * first orgs happened to use, and a vocabulary that covers food banks and
 * after-school programs but not animal rescue, legal aid, disaster relief or
 * senior services tells those orgs the product was not built for them. The set
 * below is meant to let any nonprofit find something honest for the work it
 * actually does, rather than settling for the neutral Layers mark.
 *
 * Ids are permanent. Renaming one orphans every program that stored it, so add
 * rather than rename, and never reuse an id for a different glyph.
 */
import {
  Backpack,
  Baby,
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Bus,
  Church,
  Droplets,
  Dumbbell,
  Gavel,
  Globe,
  GraduationCap,
  HandHeart,
  Handshake,
  Heart,
  Home,
  Laptop,
  Layers,
  LifeBuoy,
  Megaphone,
  Music,
  Palette,
  PawPrint,
  PiggyBank,
  Recycle,
  Shield,
  ShoppingBasket,
  Sprout,
  Stethoscope,
  Sun,
  Tent,
  Users,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface ProgramIconEntry {
  id: string;
  label: string;
  Icon: LucideIcon;
}

/**
 * Ordered by how often a grassroots nonprofit is likely to reach for it, so the
 * common marks sit at the head of the rail and nobody scrolls to find "meals".
 */
export const PROGRAM_ICON_CATALOG: readonly ProgramIconEntry[] = [
  { id: 'meals', label: 'Meals and food', Icon: Utensils },
  { id: 'pantry', label: 'Pantry and goods', Icon: ShoppingBasket },
  { id: 'housing', label: 'Housing and shelter', Icon: Home },
  { id: 'health', label: 'Health and clinical', Icon: Stethoscope },
  { id: 'mental-health', label: 'Mental health', Icon: Brain },
  { id: 'youth', label: 'Youth and families', Icon: Users },
  { id: 'early-years', label: 'Early years and childcare', Icon: Baby },
  { id: 'school', label: 'Tutoring and literacy', Icon: BookOpen },
  { id: 'after-school', label: 'After school', Icon: Backpack },
  { id: 'college', label: 'College and scholarships', Icon: GraduationCap },
  { id: 'mentoring', label: 'Mentoring', Icon: Handshake },
  { id: 'workforce', label: 'Jobs and workforce', Icon: Briefcase },
  { id: 'skills', label: 'Trades and repair', Icon: Wrench },
  { id: 'tech', label: 'Technology and STEM', Icon: Laptop },
  { id: 'money', label: 'Financial wellbeing', Icon: PiggyBank },
  { id: 'legal', label: 'Legal aid', Icon: Gavel },
  { id: 'advocacy', label: 'Advocacy and civic', Icon: Megaphone },
  { id: 'seniors', label: 'Seniors and care', Icon: HandHeart },
  { id: 'health-access', label: 'Wellbeing and support', Icon: Heart },
  { id: 'animals', label: 'Animals', Icon: PawPrint },
  { id: 'environment', label: 'Environment and gardens', Icon: Sprout },
  { id: 'recycling', label: 'Reuse and recycling', Icon: Recycle },
  { id: 'water', label: 'Water and sanitation', Icon: Droplets },
  { id: 'disaster', label: 'Disaster and emergency', Icon: LifeBuoy },
  { id: 'safety', label: 'Safety and protection', Icon: Shield },
  { id: 'transport', label: 'Transport and delivery', Icon: Bus },
  { id: 'recreation', label: 'Recreation and cycling', Icon: Bike },
  { id: 'sports', label: 'Sport and fitness', Icon: Dumbbell },
  { id: 'arts', label: 'Arts and making', Icon: Palette },
  { id: 'music', label: 'Music and performance', Icon: Music },
  { id: 'outdoors', label: 'Camps and outdoors', Icon: Tent },
  { id: 'seasonal', label: 'Seasonal', Icon: Sun },
  { id: 'faith', label: 'Faith and congregation', Icon: Church },
  { id: 'community', label: 'Community and place', Icon: Building2 },
  { id: 'global', label: 'Global and newcomers', Icon: Globe },
  { id: 'general', label: 'General', Icon: Layers },
];

const BY_ID: Record<string, ProgramIconEntry> = Object.fromEntries(
  PROGRAM_ICON_CATALOG.map((entry) => [entry.id, entry]),
);

/** Resolve a stored id to its entry, or null when the id is unknown or absent. */
export function programIconById(id: string | null | undefined): ProgramIconEntry | null {
  if (typeof id !== 'string' || id.trim() === '') return null;
  return BY_ID[id.trim()] ?? null;
}

/**
 * The catalog id for a glyph the inference table picked, so the picker can show
 * which entry "Auto" currently resolves to. Returns null for a component that
 * is not in the catalog, which keeps this total.
 */
export function programIconIdFor(Icon: LucideIcon): string | null {
  return PROGRAM_ICON_CATALOG.find((entry) => entry.Icon === Icon)?.id ?? null;
}

/** Every valid id, for contract validation. */
export const PROGRAM_ICON_IDS: readonly string[] = PROGRAM_ICON_CATALOG.map((entry) => entry.id);
