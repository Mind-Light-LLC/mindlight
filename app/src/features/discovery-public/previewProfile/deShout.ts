/**
 * De-shout: turn IRS-import ALL CAPS prose back into readable sentences.
 *
 * **Why this is a render-time fix and not a data migration.** 182 of the 629
 * organizations in the directory carry a `mission_statement` that is entirely
 * uppercase, because that is how the text arrives from the 990 e-file and the
 * Business Master File: the IRS stores those fields shouted. The profile's
 * synopsis reads `mission_statement` first, so nearly a third of every profile
 * opened from the map led with a paragraph in block capitals. Rewriting the
 * column would fix today's rows and none of tomorrow's, because the next BMF
 * import shouts again. Normalizing at the point of display fixes both, and it
 * keeps the imported value intact for anyone who needs to compare against the
 * filing.
 *
 * **Why sentence case and not title case.** These are sentences, not headings.
 * "The Mission Of Marin Ballet Is To Provide Excellent Dance Training" is a
 * different kind of wrong from the block capitals it replaced.
 *
 * **The proper-noun problem, and the phrase rule that solves it.** Lowercasing
 * everything destroys the names inside the sentence: "MARIN BALLET" becomes
 * "marin ballet". The obvious repair, treating every word of the organization's
 * own name as a proper noun, over-corrects badly, because those names are full
 * of common words. "Huntington's Disease Society of America" would teach the
 * function to capitalize "disease", "society" and "of" everywhere they appear.
 * So known names are matched as WHOLE PHRASES rather than word by word: the
 * string "marin ballet" is restored to "Marin Ballet", while a bare "disease"
 * elsewhere in the sentence is left alone.
 */

/**
 * Acronyms that must survive lowercasing.
 *
 * **Every entry here is a string that is NOT also an ordinary English word**,
 * and that rule was learned the expensive way. The first version of this list
 * carried WHO, AIDS, SNAP, STEM and STEAM, all real and all relevant to this
 * corpus. Run over ten actual production missions it produced "those patients
 * WHO cannot afford proper care" and "energy specialists WHO inspect", because
 * the World Health Organization and the pronoun are the same four letters. A
 * wrong capital in the middle of a sentence is more jarring than a missed one,
 * so an ambiguous acronym is dropped rather than guessed at.
 *
 * Two-letter entries are omitted for the same reason: "MS", "VA" and "AA" are
 * as likely to be Ms., Virginia, or the start of a sentence. Place names reach
 * the function through the phrase list instead.
 */
const ACRONYMS: ReadonlySet<string> = new Set([
  'usa',
  'hiv',
  'lgbt',
  'lgbtq',
  'ged',
  'esl',
  'pta',
  'pto',
  'ymca',
  'ywca',
  'naacp',
  'aspca',
  'irs',
  'ceo',
  'cfo',
  'cpr',
  'emt',
  'icu',
  'nicu',
  'ppe',
  'covid',
  'als',
  'adhd',
  'asd',
  'ptsd',
  'wic',
  'tanf',
  'hud',
  'ngo',
  'cdc',
  'fda',
  'epa',
  'usda',
  'dei',
  'bipoc',
  'hbcu',
  'iep',
]);

/**
 * Names that are capitalized in English no matter where they appear, so they
 * can be restored without knowing anything about the organization.
 *
 * The bar for inclusion is "always capitalized, in every context", which is
 * what keeps this from becoming a guess. Places and demonyms qualify. Words
 * like "gospel" and "church" do not, because they are lowercase as often as
 * not, and this list is only allowed to be safe.
 *
 * It exists because the org-name phrases alone cannot reach a mission that
 * names its state, its faith, or the communities it serves, and those are
 * common: the largest single category in the directory is religion-related.
 * It does not attempt counties, neighborhoods, or personal names, which stay
 * lowercase. That is a known and accepted limitation: a missing capital reads
 * as a typo, while the block capitals it replaced read as a system that does
 * not care.
 */
const ALWAYS_CAPITALIZED: readonly string[] = [
  // States and the country. Multi-word entries are matched as phrases, so
  // "north carolina" is restored whole rather than word by word.
  'Alabama',
  'Alaska',
  'Arizona',
  'Arkansas',
  'California',
  'Colorado',
  'Connecticut',
  'Delaware',
  'Florida',
  'Georgia',
  'Hawaii',
  'Idaho',
  'Illinois',
  'Indiana',
  'Iowa',
  'Kansas',
  'Kentucky',
  'Louisiana',
  'Maine',
  'Maryland',
  'Massachusetts',
  'Michigan',
  'Minnesota',
  'Mississippi',
  'Missouri',
  'Montana',
  'Nebraska',
  'Nevada',
  'New Hampshire',
  'New Jersey',
  'New Mexico',
  'New York',
  'North Carolina',
  'North Dakota',
  'Ohio',
  'Oklahoma',
  'Oregon',
  'Pennsylvania',
  'Rhode Island',
  'South Carolina',
  'South Dakota',
  'Tennessee',
  'Texas',
  'Utah',
  'Vermont',
  'Virginia',
  'Washington',
  'West Virginia',
  'Wisconsin',
  'Wyoming',
  'United States',
  'America',
  'American',
  // Faiths and their adjectives.
  'God',
  'Jesus',
  'Christ',
  'Christian',
  'Christianity',
  'Islam',
  'Islamic',
  'Muslim',
  'Jewish',
  'Judaism',
  'Catholic',
  'Protestant',
  'Hindu',
  'Buddhist',
  'Sikh',
  'Bible',
  'Torah',
  'Quran',
  // Demonyms and languages.
  'African',
  'African American',
  'Asian',
  'Latino',
  'Latina',
  'Latinx',
  'Hispanic',
  'Native American',
  'Indigenous',
  'English',
  'Spanish',
];

/** Letters only, so digits and punctuation never sway the shouting ratio. */
function letterStats(text: string): { total: number; upper: number } {
  let total = 0;
  let upper = 0;
  for (const char of text) {
    if (!/\p{L}/u.test(char)) continue;
    total += 1;
    if (char === char.toUpperCase() && char !== char.toLowerCase()) upper += 1;
  }
  return { total, upper };
}

/**
 * True when the text is shouted rather than merely emphatic.
 *
 * A ratio rather than `text === text.toUpperCase()`, because the imported rows
 * are not always pure: a stray lowercase "s" or a mixed-case proper noun inside
 * an otherwise capitalized paragraph would make a strict equality test miss it.
 * The 12-letter floor keeps short legitimate strings ("HDSA", "YMCA OF THE
 * ROCKIES" as a NAME rather than prose) out of scope; this function is applied
 * to sentences, not to labels.
 */
export function isShouting(text: string): boolean {
  const { total, upper } = letterStats(text);
  if (total < 12) return false;
  return upper / total >= 0.85;
}

/**
 * Filing placeholders that are not prose and must never render as a synopsis.
 *
 * Four rows in the directory carry one of these ("SEE SCHEDULE O", "SEE SCH O",
 * "See below"). They are cross-references to a part of the 990 we did not
 * import, so the honest handling is to treat the field as empty and let the
 * caller fall through to the next candidate, rather than print a filing
 * instruction to a donor.
 */
export function isPlaceholderProse(text: string | null | undefined): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (trimmed === '') return true;
  return /^(see\b|n\/?a$|none$|not applicable$|same as above$|refer to\b)/i.test(trimmed);
}

/** Escape a phrase for use inside a RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Capitalize the first letter of the string and of every sentence after it.
 *
 * Only ever raises case, never lowers it, so it is safe to run last: the
 * acronyms and proper nouns restored above it survive untouched.
 */
function sentenceCase(text: string): string {
  return text
    .replace(/^(\s*)(\p{Ll})/u, (_m, lead: string, ch: string) => lead + ch.toUpperCase())
    .replace(/([.!?]\s+)(\p{Ll})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export interface DeShoutOptions {
  /**
   * Names to restore verbatim wherever they appear, matched as whole phrases.
   * The organization's own name, its city, and its state are the useful ones.
   * Order does not matter; longer phrases are applied first so a city inside a
   * longer name does not win over the name.
   */
  properNouns?: ReadonlyArray<string | null | undefined>;
}

/**
 * Readable prose from a shouted string. Non-shouted input is returned exactly
 * as given, so this is safe to apply to every value unconditionally.
 */
export function deShout(text: string, options: DeShoutOptions = {}): string {
  if (!isShouting(text)) return text;

  let out = text.toLowerCase();

  // Whole-phrase restoration, longest first, so "Pasadena Community Foundation"
  // wins over the "Pasadena" inside it and "North Carolina" is never split. A
  // phrase must be at least three characters so a stray initial does not match
  // half the sentence. The caller's own names come first at equal length,
  // because an organization knows its own spelling better than the table does.
  const phrases = [
    ...(options.properNouns ?? []).map((value) => (typeof value === 'string' ? value.trim() : '')),
    ...ALWAYS_CAPITALIZED,
  ]
    .filter((value) => value.length >= 3 && !isShouting(value))
    .sort((a, b) => b.length - a.length);

  for (const phrase of phrases) {
    const pattern = new RegExp(`\\b${escapeRegExp(phrase.toLowerCase())}\\b`, 'g');
    out = out.replace(pattern, phrase);
  }

  // Acronyms and the standalone pronoun, word by word.
  out = out.replace(/\b\p{L}+\b/gu, (word) => {
    if (ACRONYMS.has(word)) return word.toUpperCase();
    if (word === 'i') return 'I';
    return word;
  });

  return sentenceCase(out);
}
