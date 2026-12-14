import type { AwareTokenUsage } from '../types.ts';

/**
 * Add one provider round's reported usage into the running turn total. A round
 * that reported no usage (the streaming seam on an aborted round, an older
 * provider) adds NOTHING rather than a guess, so the accumulated numbers stay
 * honest lower bounds. `total` prefers the provider's own total and falls back
 * to prompt + completion. Pure; never throws.
 */
export function addTokenUsage(
  acc: AwareTokenUsage,
  usage:
    | {
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
        cacheReadTokens?: number;
        cacheWriteTokens?: number;
      }
    | undefined,
): AwareTokenUsage {
  if (!usage) return acc;
  const prompt = Number.isFinite(usage.promptTokens) ? Math.max(0, usage.promptTokens ?? 0) : 0;
  const completion = Number.isFinite(usage.completionTokens)
    ? Math.max(0, usage.completionTokens ?? 0)
    : 0;
  const total = Number.isFinite(usage.totalTokens)
    ? Math.max(0, usage.totalTokens ?? 0)
    : prompt + completion;
  const cacheRead = Number.isFinite(usage.cacheReadTokens)
    ? Math.max(0, usage.cacheReadTokens ?? 0)
    : 0;
  const cacheWrite = Number.isFinite(usage.cacheWriteTokens)
    ? Math.max(0, usage.cacheWriteTokens ?? 0)
    : 0;
  const summedRead = (acc.cacheRead ?? 0) + cacheRead;
  const summedWrite = (acc.cacheWrite ?? 0) + cacheWrite;
  return {
    prompt: acc.prompt + prompt,
    completion: acc.completion + completion,
    total: acc.total + (total > 0 ? total : prompt + completion),
    ...(summedRead > 0 ? { cacheRead: summedRead } : {}),
    ...(summedWrite > 0 ? { cacheWrite: summedWrite } : {}),
  };
}

/** The accumulated turn usage, or null when no round reported anything. */
export function finalizeTokenUsage(acc: AwareTokenUsage): AwareTokenUsage | null {
  return acc.total > 0 ? acc : null;
}
