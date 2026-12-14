/**
 * Compatibility re-export of AWS Sovereign JSON generation (`./sovereignGenerateJson.ts`).
 * Retained for `_shared/philGrantStructure.ts`. Zero non-AWS endpoints or keys.
 */

export {
  DEFAULT_CONTENT_AI_MODEL,
  resolveContentAiModel,
  sovereignGenerateJson as openRouterGenerateJson,
  type SovereignGenerateJsonArgs as OpenRouterGenerateJsonArgs,
} from './sovereignGenerateJson.ts';
