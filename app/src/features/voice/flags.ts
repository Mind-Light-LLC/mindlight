/**
 * Phase 1 dictation flag (`VITE_VOICE_DICTATION=1`). When off, dictation
 * affordances do not render and the host surface behaves exactly as before.
 * Web Speech is the fallback transport; an OpenAI relay can back the same
 * surface later (docs/engineering/VOICE_INTEGRATION_PLAN.md sec 3.1 / 6).
 *
 * Reads `import.meta.env` at call time (not captured at module load) so flag
 * changes are picked up.
 */
export const isVoiceDictationEnabled = (): boolean =>
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_VOICE_DICTATION === '1';
