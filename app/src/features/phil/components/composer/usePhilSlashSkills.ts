import { useMemo, useState } from 'react';
import type { Dispatch, KeyboardEvent, RefObject, SetStateAction } from 'react';
import {
  PHIL_CATEGORY_SLASH_COMMANDS,
  getCategorySlashCommand,
} from '../../runtime/philCategorySlashCommands';
import { PHIL_RECIPE_SLASH_SKILLS } from '../../runtime/philRecipeSlashSkills';
import { PHIL_SKILL_CATALOG } from '../../runtime/philSkillCatalog.generated';
import { PHIL_TEMPLATE_CATALOG } from '../../runtime/philTemplateCatalog.generated';
import { getOrgSlashSkills, useOrgSlashSkills } from '../../runtime/philOrgSkillsCatalog';
import { flattenGroups, groupSlashSkills, type PhilSlashSkill } from './philSlashSkillGroups';

export type { PhilSlashSkill } from './philSlashSkillGroups';

/** Deterministic hard route emitted when a `/<category>` command is selected. */
export interface PhilSlashRoute {
  modeKey: string;
}

/** Rows the menu shows at once. Grouped, so this spans several workspaces. */
const SLASH_MENU_MAX = 12;

/**
 * The static catalog, deduped by id.
 *
 * THREE sources, and every one of them is something Phil will actually route a
 * token to:
 *   - category commands, which hard-route a workspace mode on the next send,
 *   - the generated registry catalog, one entry per hand-written skill whose
 *     manifest declares a `slash` (`registry.route()` honours exactly these),
 *   - the built-in recipe wave.
 * Org-built skills are dynamic per workspace and merge at read time.
 *
 * WHAT WAS REMOVED, 2026-08-16, and why it is not an oversight. This list also
 * concatenated `PHIL_MANIFEST_JOBS` (14) and `PHIL_CAPABILITY_CATALOG` (127).
 * Neither was ever invocable: they are job-pack ids and in-turn TOOL names, all
 * snake_case, and `leadingSlashToken` stops at an underscore, so every one of
 * those 141 tokens fell through to `assist` with the literal `/list_open_grants`
 * still sitting in the prompt. They were only ever visible once a user typed a
 * filter, which put the broken entries in front of the working ones. The menu
 * now lists what fires and nothing else.
 *
 * Category commands come FIRST so a category id (e.g. `grants`) that collides
 * with a skill token wins the dedup: the hard-routed entry takes precedence.
 */
type PhilSlashSkillEntry = PhilSlashSkill;

const SLASH_SKILLS: PhilSlashSkill[] = [
  ...PHIL_CATEGORY_SLASH_COMMANDS.map((command) => ({
    id: command.id,
    label: command.label,
    goal: command.goal,
    workspace: command.workspace,
  })),
  ...PHIL_SKILL_CATALOG.map((skill) => ({
    id: skill.id,
    label: skill.label,
    goal: skill.goal,
    workspace: skill.workspace,
  })),
  // Artifact templates. Projected from the SAME frontmatter as the engine
  // contract, so a template offered here and a template the Edge can route are
  // one set by construction. `createArtifactComposeSkills` registers one skill
  // per entry with `slash: template.slug`, and `artifact-compose.test.ts`
  // asserts every template routes; this is the listing half of that property.
  //
  // Read from the generated sibling rather than `@features/artifacts`: that
  // barrel re-exports the brand theme, which reaches `@features/discovery-public`
  // and the map feature, and importing it from here closed a cycle that killed
  // 32 test files at collection time.
  ...PHIL_TEMPLATE_CATALOG.map((template) => ({
    id: template.id,
    label: template.label,
    goal: template.goal,
    workspace: template.workspace,
  })),
  ...PHIL_RECIPE_SLASH_SKILLS.map((recipe) => ({
    id: recipe.id,
    label: recipe.label,
    goal: recipe.goal,
    workspace: recipe.workspace,
  })),
].filter((v, i, a) => a.findIndex((t) => t.id === v.id) === i);

/**
 * The static slash catalog, exported for tests.
 *
 * Exposed so a test can assert that everything listed is something that fires.
 * That property has been broken once already, at a scale (141 unroutable
 * tokens) that nobody noticed because the menu only showed them after a filter
 * was typed.
 */
export const STATIC_SLASH_SKILLS: readonly PhilSlashSkillEntry[] = SLASH_SKILLS;

/** The static catalog plus the workspace's org-built skills, deduped (static wins). */
function mergedCatalog(orgSkills: readonly PhilSlashSkill[]): PhilSlashSkill[] {
  if (orgSkills.length === 0) return SLASH_SKILLS;
  const known = new Set(SLASH_SKILLS.map((skill) => skill.id.toLowerCase()));
  return [...SLASH_SKILLS, ...orgSkills.filter((skill) => !known.has(skill.id.toLowerCase()))];
}

/**
 * Slash-command trigger detection. Follows the Slack / Notion / Linear convention:
 * the menu only opens when the trigger is the FIRST non-whitespace character of the
 * composer, so a slash inside ordinary prose ("and/or", "http://") never pops the menu.
 * Backslash triggers too — users reach for "\" often enough that ignoring it reads as
 * "the menu is broken" — and selection always inserts the canonical "/skill" form.
 */
function getSlashTrigger(text: string, selectionStart: number) {
  const before = text.slice(0, selectionStart);
  const match = /(^|\s)([/\\])([A-Za-z0-9_-]*)$/.exec(before);
  if (!match) return null;
  const query = match[3] ?? '';
  const index = before.length - query.length - 1; // position of the trigger char
  return { index, query };
}

/** A recognized leading `/skill` token in the composer text (catalog ids only). */
export interface LeadingSlashSkillToken {
  /** The literal token including the slash, e.g. `/grants`. */
  token: string;
  skillId: string;
  /** Offsets into the composer text: [start, end) of the token. */
  start: number;
  end: number;
}

/**
 * Match a leading `/skill` token against the merged catalog (static wave +
 * the workspace's org-built skills). Only a KNOWN id highlights (mid-typing
 * `/gra` stays plain), and only at the head of the composer, mirroring
 * `getSlashTrigger`. Deterministic given the loaded org catalog; drives the
 * gold token overlay.
 */
export function matchLeadingSlashSkillToken(text: string): LeadingSlashSkillToken | null {
  const match = /^(\s*)(\/[A-Za-z0-9_-]+)(?=\s|$)/.exec(text);
  if (!match) return null;
  const skillId = match[2].slice(1);
  const catalog = mergedCatalog(getOrgSlashSkills());
  const known = catalog.some((skill) => skill.id.toLowerCase() === skillId.toLowerCase());
  if (!known) return null;
  const start = match[1].length;
  return { token: match[2], skillId, start, end: start + match[2].length };
}

/**
 * Slash "skills catalog" autocomplete for the Phil composer: trigger detection,
 * filtered results, keyboard navigation, and insertion. Extracted from PhilInputArea
 * to keep that component under the modularity cap.
 */
export function usePhilSlashSkills(
  input: string,
  setInput: Dispatch<SetStateAction<string>>,
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  /**
   * Called on every selection with the resolved hard route for a `/<category>`
   * command, or `null` for a non-category (text-only) selection. Lets the
   * composer carry a `{ modeKey }` route into the next send. Bold rendering is
   * unchanged (handled by `renderText`).
   */
  onSelectRoute?: (route: PhilSlashRoute | null) => void,
) {
  const [slashIndex, setSlashIndex] = useState<number | null>(null);
  const [slashQuery, setSlashQuery] = useState('');
  const [selectedSkillIdx, setSelectedSkillIdx] = useState(0);
  const orgSkills = useOrgSlashSkills();

  /**
   * The matches, grouped by workspace. The cap rose from 6 to 12 with grouping:
   * 6 was chosen when the list was flat and the tail was 141 dead entries, so
   * cutting early hid junk. Now the tail is real skills and cutting at 6 would
   * hide entire workspaces behind a filter nobody knows to type.
   */
  const skillGroups = useMemo(() => {
    if (slashIndex === null) return [];
    const q = slashQuery.toLowerCase();
    const matches = mergedCatalog(orgSkills)
      .filter(
        (skill) =>
          skill.id.toLowerCase().includes(q) ||
          skill.label.toLowerCase().includes(q) ||
          skill.goal.toLowerCase().includes(q),
      )
      .slice(0, SLASH_MENU_MAX);
    return groupSlashSkills(matches);
  }, [slashIndex, slashQuery, orgSkills]);

  /**
   * The same rows, flat, in the order they render. Keyboard navigation walks
   * THIS, so `selectedSkillIdx` and the highlighted row cannot disagree.
   */
  const filteredSkills = useMemo(() => flattenGroups(skillGroups), [skillGroups]);

  const isOpen = slashIndex !== null && filteredSkills.length > 0;

  const detectTrigger = (text: string, selectionStart: number) => {
    const trigger = getSlashTrigger(text, selectionStart);
    if (trigger) {
      setSlashIndex(trigger.index);
      setSlashQuery(trigger.query);
      setSelectedSkillIdx(0);
    } else {
      setSlashIndex(null);
    }
  };

  const selectSkill = (skillId: string) => {
    if (slashIndex === null || !textareaRef.current) return;
    const before = input.slice(0, slashIndex);
    const after = input.slice(textareaRef.current.selectionStart || 0);
    const nextInput = `${before}/${skillId} ${after}`;
    setInput(nextInput);
    setSlashIndex(null);

    // Hard route: a category command resolves to a deterministic capability
    // override for the next send; every other selection stays text-only.
    const category = getCategorySlashCommand(skillId);
    onSelectRoute?.(category ? { modeKey: category.modeKey } : null);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const cursorPosition = before.length + skillId.length + 2;
        textareaRef.current.setSelectionRange(cursorPosition, cursorPosition);
      }
    }, 0);
  };

  /** Returns true when the key was consumed by the menu (caller should stop). */
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (slashIndex === null || filteredSkills.length === 0) return false;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSkillIdx((prev) => (prev + 1) % filteredSkills.length);
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSkillIdx((prev) => (prev - 1 + filteredSkills.length) % filteredSkills.length);
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectSkill(filteredSkills[selectedSkillIdx].id);
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setSlashIndex(null);
      return true;
    }
    return false;
  };

  return {
    skillGroups,
    filteredSkills,
    selectedSkillIdx,
    setSelectedSkillIdx,
    isOpen,
    detectTrigger,
    selectSkill,
    handleKeyDown,
  };
}
