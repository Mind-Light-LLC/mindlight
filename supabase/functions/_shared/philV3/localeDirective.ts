/**
 * Locale directive for Phil prompts (Edge / Deno runtime).
 *
 * Maps an optional locale code to a single-line system-prompt instruction telling
 * Phil to answer in that language. Returns '' for English, an empty input, or a
 * non-string, so an English (or locale-less) turn's system prompt is BYTE-IDENTICAL
 * to before this feature: zero eval drift on the English golden suite. The
 * instruction tells Phil to keep citation markers, ids, numbers, and proper names
 * (including organization names) unchanged. Pure. No `any`. No em dashes.
 */

/** Known language names for the directive, keyed by base language. */
const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  es: 'Spanish',
  ar: 'Arabic',
  fr: 'French',
  pt: 'Portuguese',
  zh: 'Chinese',
};

/** Base language of a locale tag (e.g. `es-MX` -> `es`). */
function baseLanguage(locale: string): string {
  return locale.trim().toLowerCase().split('-')[0];
}

/**
 * Build the answer-in-locale instruction, or '' for English / empty / non-string.
 * English is the default and yields no instruction, so the prompt is unchanged.
 */
export function buildLocaleDirective(locale: unknown): string {
  if (typeof locale !== 'string') return '';
  const base = baseLanguage(locale);
  if (base.length === 0 || base === 'en') return '';
  const name = LANGUAGE_NAMES[base];
  const language = name ? `${name} (locale "${base}")` : `the language with locale code "${base}"`;
  return (
    `Respond to the user in ${language}. Keep any bracketed citation markers like ` +
    '[program:abc], ids, numbers, and proper names (including organization names) unchanged.'
  );
}

/** Append the locale directive to a system prompt, unchanged for English / empty. */
export function withLocaleDirective(system: string, locale: unknown): string {
  const directive = buildLocaleDirective(locale);
  if (directive.length === 0) return system;
  return `${system}\n\n${directive}`;
}
