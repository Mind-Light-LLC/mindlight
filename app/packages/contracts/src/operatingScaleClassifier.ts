/**
 * OPERATING SCALE CLASSIFIER
 *
 * `operating_scale` is not a claim about how far an organization's work reaches.
 * It decides WHEN A PIN BECOMES VISIBLE on the discovery map: global renders from
 * space and competes for 100 slots at the default camera, local appears at zoom 7.5.
 * Read every rule below as "should this pin be visible from here", not "is this org
 * international".
 *
 * That distinction is why the revenue ceiling is not a lie. Landmine Relief Fund
 * (EIN on file, $573,685 revenue) genuinely works overseas, and still should not
 * outrank Los Angeles organizations on the opening view of a Los Angeles map.
 *
 * Replaces the keyword scan in `inferOperatingScale`, which matched bare substrings
 * across name + description + issue + solution + mission + tagline and promoted on
 * any hit with no sanity check. Measured against the 3,281-organization Los Angeles
 * candidate pool, its clearest failure was:
 *
 *   U S MERCHANT MARINE VETERANS OF WORLD WAR II  ->  "WORLD" -> global
 *
 * A US veterans group rendered from space because WORLD is a substring of WORLD WAR.
 *
 * Ordering principle: filed evidence beats name shape, name shape beats nothing, and
 * revenue can only ever DEMOTE. Every verdict carries the rule that produced it so
 * `operating_scale_rationale` stops being empty and a wrong call can be found later.
 */

export type OperatingScale = 'global' | 'national' | 'regional' | 'local';

/** Ascending reach. Used only to compare against the revenue ceiling. */
const RANK: Record<OperatingScale, number> = { local: 0, regional: 1, national: 2, global: 3 };

export type ScaleEvidence = {
  name?: string | null;
  /** The organization's own city, for the "named after where it operates" rule. */
  city?: string | null;
  /** IRS NTEE code. Major group Q is International, Foreign Affairs. */
  nteeCode?: string | null;
  /** IRS BMF AFFILIATION: 1 central, 2 intermediate, 3 independent, 6/9 subordinate. */
  affiliationCode?: string | null;
  /** IRS BMF GROUP exemption number. "0000" or blank means not under a group ruling. */
  groupExemptionNumber?: string | null;
  /**
   * `service_area` column: an explicit statement of scope from the enrichment
   * pipeline ("International", "Statewide"). Ranked below filed IRS data but above
   * name shape, because it is a claim about scope rather than a word that happens
   * to appear in a title.
   */
  serviceArea?: string | null;
  /** Most recent total revenue. Null disables the ceiling rather than guessing. */
  revenue?: number | null;
};

export type ScaleVerdict = {
  scale: OperatingScale;
  /** Stable identifier for the rule that fired. Safe to parse. */
  rule: string;
  /** Human sentence written to `operating_scale_rationale`. */
  rationale: string;
  /** True when the revenue ceiling demoted the rule's own verdict. */
  ceilingApplied: boolean;
};

/**
 * Phrases stripped before token matching, because they contain a scale token as a
 * fragment of an unrelated proper noun. Order matters only in that longer phrases
 * should precede shorter ones they contain.
 */
const BLOCKED_PHRASES = [
  'WORLD WAR',
  'OLD WORLD',
  'NEW WORLD',
  'WORLD CLASS',
  'WORLD TRADE CENTER',
  'THIRD WORLD', // usually a descriptor of beneficiaries, not the org's own footprint
  // "International School" is a school naming convention, not a footprint claim.
  // Measured against the Los Angeles pool these were the entire remaining global
  // false-positive class: Goethe International Charter Schools (Mar Vista),
  // Santa Clarita Valley International School, UC Academy International.
  'INTERNATIONAL SCHOOL',
  'INTERNATIONAL CHARTER',
  'INTERNATIONAL ACADEMY',
  'INTERNATIONAL BACCALAUREATE',
  'INTERNATIONAL PRESCHOOL',
];

/**
 * Institutions that serve whoever can physically reach a campus. A school does not
 * gain reach by being named for a curriculum, so name tokens may not push these past
 * regional. NTEE B2x/B3x are elementary and secondary schools.
 */
const SITE_BOUND_NAME = /\b(SCHOOL|SCHOOLS|ACADEMY|PRESCHOOL|MONTESSORI|CHARTER)\b/;

function isSiteBoundInstitution(normalizedName: string, ntee: string): boolean {
  if (/^B[23]/.test(ntee)) return true;
  return SITE_BOUND_NAME.test(normalizedName);
}

const GLOBAL_TOKENS = /\b(INTERNATIONAL|WORLDWIDE|GLOBAL|INTERCONTINENTAL)\b/;
const NATIONAL_TOKENS =
  /\b(NATIONAL|NATIONWIDE|AMERICAN|AMERICA|USA|U\s+S\s+A|UNITED\s+STATES|U\s+S)\b/;
const REGIONAL_TOKENS =
  /\b(GREATER|SOUTHERN\s+CALIFORNIA|NORTHERN\s+CALIFORNIA|SO\s+CAL|COUNTY|VALLEY|METROPOLITAN|REGIONAL|TRI\s+CITY|BASIN)\b/;

/** Uppercase, strip punctuation to spaces, collapse runs. Keeps token boundaries honest. */
export function normalizeForTokens(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBlockedPhrases(normalized: string): string {
  let out = normalized;
  for (const phrase of BLOCKED_PHRASES) {
    out = out.split(phrase).join(' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Revenue ceiling. Returns the highest tier an organization of this size may occupy.
 * Null revenue returns `global`, i.e. no ceiling, because absence of a number is not
 * evidence of smallness.
 */
export function scaleCeilingForRevenue(revenue: number | null | undefined): OperatingScale {
  if (typeof revenue !== 'number' || !Number.isFinite(revenue) || revenue <= 0) return 'global';
  if (revenue < 1_000_000) return 'regional';
  if (revenue < 5_000_000) return 'national';
  return 'global';
}

function isSubordinate(affiliation: string | null | undefined): boolean {
  const code = (affiliation ?? '').trim();
  return code === '6' || code === '9';
}

function isCentralOrg(affiliation: string | null | undefined): boolean {
  return (affiliation ?? '').trim() === '1';
}

function hasGroupRuling(group: string | null | undefined): boolean {
  const g = (group ?? '').trim().replace(/^0+/, '');
  return g.length > 0;
}

/**
 * Reads the `service_area` column, which the enrichment pipeline fills with free
 * text. Returns null only when the value says nothing about scope at all.
 *
 * The first version matched scope words only, and BOTH values that actually exist in
 * production fell straight through it:
 *
 *   "Pasadena area"       : a bare place name, no scope word
 *   "Los Angeles County"  : the regex had `multi-county`, not `county`
 *
 * So the rung existed and never once fired. `county`, `region`, `metro` and friends
 * are now regional, and a short value carrying no scope word is treated as a locality
 * claim: someone who writes a place name into a service-area field is naming where
 * they work. The two are reported separately (`kind`) so the rationale can say which
 * happened, and a locality guess never masquerades as a stated scope.
 */
// Trailing \w* rather than \b: a closing boundary rejects the adverbial forms these
// fields are actually written in. "Serves internationally" failed /\binternational\b/
// because the word continues past the boundary, and then fell through to the
// place-name branch and came back local. Leading \b is kept, so "national" cannot
// match inside "international".
const AREA_GLOBAL =
  /\b(international|global|worldwide|overseas|multiple countries|cross[- ]border)\w*/;
const AREA_NATIONAL =
  /\b(national|nationwide|countrywide)\w*|\ball 50 states\b|\bacross the (us|country|nation)\b/;
const AREA_REGIONAL =
  /\b(regional|region|statewide|state[- ]wide|multi[- ]county|counties|county|tri[- ]state|metro|metropolitan|greater|valley|basin)\w*/;
const AREA_LOCAL =
  /\b(local|city|citywide|neighborhood|neighbourhood|community|district|town|township|borough|village|campus|area|vicinity|surrounding)\w*/;

/** A place name is capitalized. Prose written into the field usually is not. */
function looksLikeProperNoun(raw: string): boolean {
  const first = raw.trim().split(/\s+/)[0] ?? '';
  return /^[A-Z]/.test(first);
}

/** Word count above which an unrecognized value is prose, not a place name. */
const MAX_PLACE_NAME_WORDS = 6;

export type ServiceAreaVerdict = {
  scale: OperatingScale;
  /** `scope_word` when the text stated a scope; `place_name` when it named a place. */
  kind: 'scope_word' | 'place_name';
};

export function readServiceArea(raw: string | null | undefined): ServiceAreaVerdict | null {
  const area = (raw ?? '').toLowerCase().trim();
  if (!area) return null;

  // Widest first: an area that says "international" is international even if it also
  // names a city ("international, based in Los Angeles").
  if (AREA_GLOBAL.test(area)) return { scale: 'global', kind: 'scope_word' };
  if (AREA_NATIONAL.test(area)) return { scale: 'national', kind: 'scope_word' };
  // Regional before local so "Los Angeles County" is a county claim, not a city one.
  if (AREA_REGIONAL.test(area)) return { scale: 'regional', kind: 'scope_word' };
  if (AREA_LOCAL.test(area)) return { scale: 'local', kind: 'scope_word' };

  // No scope word. A short, capitalized value is a place name; anything longer or
  // lowercase is prose we should not guess from, so it falls through to the name and
  // city rules below.
  const words = area.split(/\s+/).filter(Boolean);
  if (words.length > 0 && words.length <= MAX_PLACE_NAME_WORDS && looksLikeProperNoun(raw ?? '')) {
    return { scale: 'local', kind: 'place_name' };
  }
  return null;
}

type Rule = { rule: string; scale: OperatingScale; rationale: string };

function applyLadder(evidence: ScaleEvidence): Rule {
  const rawName = evidence.name ?? '';
  const normalized = normalizeForTokens(rawName);
  const searchable = stripBlockedPhrases(normalized);
  const ntee = (evidence.nteeCode ?? '').trim().toUpperCase();

  // 1. Filed structure beats everything. A subordinate under a group ruling is a local
  //    chapter however national its parent's name is.
  if (isSubordinate(evidence.affiliationCode) && hasGroupRuling(evidence.groupExemptionNumber)) {
    return {
      rule: 'irs.affiliation.subordinate',
      scale: 'local',
      rationale: `IRS BMF lists this as a subordinate organization under group exemption ${evidence.groupExemptionNumber}, so it is a local chapter regardless of the parent name.`,
    };
  }

  if (isCentralOrg(evidence.affiliationCode) && hasGroupRuling(evidence.groupExemptionNumber)) {
    return {
      rule: 'irs.affiliation.central',
      scale: 'national',
      rationale: `IRS BMF lists this as the central organization of group exemption ${evidence.groupExemptionNumber}, which implies subordinates beyond this locality.`,
    };
  }

  // 2. NTEE major group Q is International, Foreign Affairs and National Security.
  if (ntee.startsWith('Q')) {
    return {
      rule: 'ntee.major.q',
      scale: 'global',
      rationale: `NTEE code ${ntee} places this in major group Q, international and foreign affairs.`,
    };
  }

  // 3. Explicit service_area statement from enrichment. Above name shape because it
  //    is a claim about scope; below IRS data because it is derived, not filed.
  const areaVerdict = readServiceArea(evidence.serviceArea);
  if (areaVerdict) {
    return {
      rule: `service_area.${areaVerdict.scale}`,
      scale: areaVerdict.scale,
      rationale:
        areaVerdict.kind === 'scope_word'
          ? `The service_area field states "${evidence.serviceArea}".`
          : `The service_area field names a place ("${evidence.serviceArea}") rather than a scope, which reads as a locality claim.`,
    };
  }

  // 4. Name shape, token anchored, after removing proper-noun fragments.
  if (GLOBAL_TOKENS.test(searchable)) {
    return {
      rule: 'name.token.global',
      scale: 'global',
      rationale: 'Organization name carries an international scope token.',
    };
  }

  if (NATIONAL_TOKENS.test(searchable)) {
    return {
      rule: 'name.token.national',
      scale: 'national',
      rationale: 'Organization name carries a national scope token.',
    };
  }

  if (REGIONAL_TOKENS.test(searchable)) {
    return {
      rule: 'name.token.regional',
      scale: 'regional',
      rationale: 'Organization name carries a regional scope token.',
    };
  }

  // 5. Named after the place it sits in, e.g. Pasadena Humane Society.
  const city = normalizeForTokens(evidence.city);
  if (city && normalized.includes(city)) {
    return {
      rule: 'name.matches.city',
      scale: 'local',
      rationale: `Organization name contains its own city (${evidence.city}), indicating a single-community footprint.`,
    };
  }

  return {
    rule: 'default.local',
    scale: 'local',
    rationale: 'No scope signal found in filed structure, NTEE code, or name. Defaulted to local.',
  };
}

/**
 * Classify one organization. Pure: same evidence always yields the same verdict, so
 * a reclassification run is diffable.
 */
export function classifyOperatingScale(evidence: ScaleEvidence): ScaleVerdict {
  const base = applyLadder(evidence);

  // Site-bound institutions are capped only when a NAME heuristic promoted them.
  // Filed evidence (group ruling, NTEE) is left alone: a central organization of a
  // school group ruling may legitimately be national.
  const normalizedName = normalizeForTokens(evidence.name);
  const ntee = (evidence.nteeCode ?? '').trim().toUpperCase();
  const fromName = base.rule.startsWith('name.');

  const siteBound = fromName && isSiteBoundInstitution(normalizedName, ntee);

  // An organization that names itself after one city is anchored to it, whatever
  // scope token also appears. International Institute of Los Angeles serves Los
  // Angeles County; it should not compete with International Medical Corps for a
  // slot on the opening view.
  const ownCity = normalizeForTokens(evidence.city);
  const cityAnchored = fromName && Boolean(ownCity) && normalizedName.includes(ownCity);

  const revenueCeiling = scaleCeilingForRevenue(evidence.revenue);
  const heuristicCap: OperatingScale | null = siteBound || cityAnchored ? 'regional' : null;
  const ceiling: OperatingScale =
    heuristicCap && RANK[heuristicCap] < RANK[revenueCeiling] ? heuristicCap : revenueCeiling;

  if (RANK[base.scale] <= RANK[ceiling]) {
    return { ...base, ceilingApplied: false };
  }

  let kind: string;
  let reason: string;
  if (siteBound) {
    kind = 'sitebound';
    reason =
      'it is a campus-based institution, which serves whoever can reach it rather than a wider footprint';
  } else if (cityAnchored) {
    kind = 'cityanchored';
    reason = `its name is anchored to ${evidence.city}, indicating it serves that community`;
  } else {
    kind = 'revenue';
    reason = `reported revenue of $${Math.round(evidence.revenue as number).toLocaleString('en-US')} does not support the ${base.scale} tier on the discovery map`;
  }

  return {
    scale: ceiling,
    rule: `${base.rule}+ceiling.${kind}`,
    rationale: `${base.rationale} Capped at ${ceiling} because ${reason}.`,
    ceilingApplied: true,
  };
}
