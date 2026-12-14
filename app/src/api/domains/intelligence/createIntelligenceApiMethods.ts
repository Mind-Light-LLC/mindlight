import type { IntelligenceApiGetter } from './intelligenceApiTypes';
import { intelligenceApiAgentAccessMethods } from './agentAccess';
import { intelligenceApiAgentActivityMethods } from './agentActivity';
import { intelligenceApiMethodsPart1 } from './intelligenceApiPart1';
import { intelligenceApiMethodsPart2 } from './intelligenceApiPart2';
import { intelligenceApiMethodsPart3 } from './intelligenceApiPart3';
import { intelligenceApiMethodsPart3b } from './intelligenceApiPart3b';
import { intelligenceApiMethodsPart4 } from './intelligenceApiPart4';
import { intelligenceApiVoiceMethods } from './intelligenceApiVoice';
import { intelligenceApiPhilApprovedWriteMethods } from './philApprovedWriteActions';
import { intelligenceApiPhilCommitMethods } from './philCommitActions';
import { intelligenceApiWebsiteImportMethods } from './websiteImportQueue';

/**
 * Composes the canonical `intelligenceApi` surface from slices (see `../intelligence.ts`).
 */
export function createIntelligenceApiMethods(get: IntelligenceApiGetter) {
  return {
    ...intelligenceApiMethodsPart1(get),
    ...intelligenceApiMethodsPart2(get),
    ...intelligenceApiMethodsPart3(get),
    ...intelligenceApiMethodsPart3b(get),
    ...intelligenceApiMethodsPart4(get),
    ...intelligenceApiVoiceMethods(),
    ...intelligenceApiPhilCommitMethods(),
    ...intelligenceApiPhilApprovedWriteMethods(),
    ...intelligenceApiWebsiteImportMethods(),
    ...intelligenceApiAgentAccessMethods(),
    ...intelligenceApiAgentActivityMethods(),
  };
}

export type { IntelligenceApiGetter } from './intelligenceApiTypes';
