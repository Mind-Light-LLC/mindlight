import { createIntelligenceApiMethods } from './intelligence/createIntelligenceApiMethods';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * INTELLIGENCE DOMAIN API  —  canonical Phil / agent client surface
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * **This is the single canonical surface** for Phil, agent, and staged-runtime
 * calls (see `docs/engineering/PHIL_PIPELINE.md`). Web code should import
 * `intelligenceApi` from `@api`.
 *
 * Covers: Phil AI assistant, semantic search, collective discovery,
 * auditor agent, tactical agent, and other AI-powered features.
 *
 * Implementation is composed in `./intelligence/createIntelligenceApiMethods.ts` to satisfy file-size limits.
 */

export const intelligenceApi = createIntelligenceApiMethods(() => intelligenceApi);
