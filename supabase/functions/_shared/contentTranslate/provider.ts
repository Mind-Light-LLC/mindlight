/**
 * Translation provider seam (Edge / Deno runtime).
 *
 * ONE `translateText()` interface so the underlying provider is a config swap,
 * not a contract change. Routes through Mind Light's AWS Sovereign JSON helper
 * (`sovereignGenerateJson`), reading `PHIL_OPENAI_API_KEY` and `CONTENT_AI_MODEL`
 * on Edge only, never a `VITE_` variable. No `any`. No em dashes.
 */

import { sovereignGenerateJson } from '../sovereignGenerateJson.ts';

export interface TranslateProviderArgs {
  /** Org description body ONLY. Never the org name. */
  text: string;
  sourceLocale?: string;
  targetLocale: string;
}

export interface TranslateProviderResult {
  translatedText: string;
  provider: string;
}

/** The swappable provider seam the orchestration calls. */
export interface TranslateProvider {
  translateText(args: TranslateProviderArgs): Promise<TranslateProviderResult>;
}

/** Human language name for a locale code, for the translation instruction. */
const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  en: 'English',
  es: 'Spanish',
  ar: 'Arabic',
  fr: 'French',
  pt: 'Portuguese',
  zh: 'Chinese',
};

function languageName(locale: string): string {
  const base = locale.trim().toLowerCase().split('-')[0];
  return LANGUAGE_NAMES[base] ?? locale;
}

/** Parse the provider's JSON reply `{ "translation": string }`, falling back to the source. */
function parseTranslation(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return fallback;
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return trimmed || fallback;
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    const value = parsed.translation;
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The default LLM-backed provider. Instructs the model to translate the body into
 * the target language while preserving meaning, formatting, and proper names (it
 * is told NOT to translate organization names). Returns the source text unchanged
 * if the model reply cannot be parsed, so the caller never gets an empty body.
 */
export function createLlmTranslateProvider(): TranslateProvider {
  return {
    async translateText({ text, sourceLocale, targetLocale }) {
      const target = languageName(targetLocale);
      const sourceClause = sourceLocale ? ` from ${languageName(sourceLocale)}` : '';
      const systemInstruction =
        `You are a professional translator. Translate the user's text${sourceClause} into ${target}. ` +
        'Preserve meaning, tone, numbers, and formatting. Do NOT translate the proper names of ' +
        'organizations, people, or places; keep them in their original form. Do not add commentary. ' +
        'Do not use an em dash. Reply as JSON {"translation": string} only.';
      const { text: raw } = await sovereignGenerateJson({
        systemInstruction,
        userText: text,
        temperature: 0.2,
        maxOutputTokens: 2000,
      });
      return { translatedText: parseTranslation(raw, text), provider: 'aws-sovereign' };
    },
  };
}
