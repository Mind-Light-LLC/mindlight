/**
 * Deterministic, zero-LLM locale detection and prompt directive for Phil.
 * Script checks win first (CJK, Vietnamese diacritics), then stopword scoring
 * for Spanish and Tagalog. Anything uncertain falls back safely.
 */

export type PhilLocale = 'en' | 'es' | 'zh' | 'vi' | 'tl';

const SUPPORTED: readonly PhilLocale[] = ['en', 'es', 'zh', 'vi', 'tl'];
const LANGUAGE_NAMES: Record<Exclude<PhilLocale, 'en'>, string> = {
  es: 'Spanish',
  zh: 'Chinese',
  vi: 'Vietnamese',
  tl: 'Tagalog',
};

const SPANISH_WORDS: ReadonlySet<string> = new Set([
  'el',
  'la',
  'los',
  'las',
  'de',
  'que',
  'y',
  'en',
  'un',
  'una',
  'por',
  'para',
  'con',
  'es',
  'son',
  'est\u00e1',
  'cu\u00e1nto',
  'cu\u00e1ntos',
  'c\u00f3mo',
  'qu\u00e9',
  'donde',
  'd\u00f3nde',
  'hola',
  'gracias',
  'necesito',
  'puedo',
  'tengo',
  'nuestro',
  'nuestra',
  'subvenci\u00f3n',
  'voluntarios',
  'donantes',
  'del',
  'al',
]);

const TAGALOG_WORDS: ReadonlySet<string> = new Set([
  'ang',
  'ng',
  'mga',
  'sa',
  'na',
  'ako',
  'ikaw',
  'siya',
  'kami',
  'kayo',
  'namin',
  'natin',
  'ay',
  'at',
  'ito',
  'iyan',
  'po',
  'opo',
  'salamat',
  'paano',
  'ilan',
  'magkano',
  'kailan',
  'saan',
  'ano',
  'bakit',
  'hindi',
  'oo',
  'gusto',
  'kailangan',
  'pwede',
  'maaari',
  'para',
]);

const VIETNAMESE_MARKS = /[\u01a1\u01b0\u0103\u0111\u1ea0-\u1ef9]/i;
const CJK = /[\u3400-\u9fff]/;
const SPANISH_MARKS = /[\u00bf\u00a1\u00f1]/i;

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((t) => t.length > 0);
}

function score(words: readonly string[], lexicon: ReadonlySet<string>): number {
  return words.reduce((n, w) => (lexicon.has(w) ? n + 1 : n), 0);
}

export function isPhilLocale(value: string): value is PhilLocale {
  return (SUPPORTED as readonly string[]).includes(value);
}

function normalizeFallback(fallbackLocale: string | undefined): PhilLocale {
  if (fallbackLocale === undefined) return 'en';
  const base = fallbackLocale.toLowerCase().split(/[-_]/)[0];
  if (base === 'fil') return 'tl';
  return isPhilLocale(base) ? base : 'en';
}

export function detectUserLocale(text: string, fallbackLocale?: string): PhilLocale {
  const fallback = normalizeFallback(fallbackLocale);
  const trimmed = text.trim();
  if (trimmed.length === 0) return fallback;
  if (CJK.test(trimmed)) return 'zh';
  if (VIETNAMESE_MARKS.test(trimmed)) return 'vi';
  const words = tokens(trimmed);
  let es = score(words, SPANISH_WORDS);
  if (SPANISH_MARKS.test(trimmed)) es += 1;
  const tl = score(words, TAGALOG_WORDS);
  if (es >= 2 && es > tl) return 'es';
  if (tl >= 2 && tl > es) return 'tl';
  return fallback;
}

export function buildLocaleMatchDirective(locale: string): string {
  const code = normalizeFallback(locale);
  if (code === 'en') return '';
  const name = LANGUAGE_NAMES[code];
  return [
    `LANGUAGE: The user is writing in ${name}. Reply naturally in ${name}.`,
    'Keep every canonical [kind:id] citation token exactly as written, untranslated.',
    'Keep ledger numbers, dollar amounts, and dates exact; never round or reformat them.',
  ].join(' ');
}
