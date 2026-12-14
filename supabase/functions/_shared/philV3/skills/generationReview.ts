import type { GenerateRequest, Provider } from '../providers/types.ts';
import type { AwareTokenUsage } from '../agent/types.ts';
import { isAblated } from '../ablation.ts';

export interface DraftReview<T> {
  value: T | null;
  issues: string[];
}
export interface ReviewedGeneration<T> extends DraftReview<T> {
  status: 'accepted' | 'rejected' | 'provider_error';
  attempts: number;
  modelId: string | null;
  tokens: AwareTokenUsage | null;
}

/** One repair for a rejected draft; provider resilience owns transport retries. */
export async function generateReviewed<T>(args: {
  provider: Provider;
  request: GenerateRequest;
  review: (text: string) => DraftReview<T> | Promise<DraftReview<T>>;
}): Promise<ReviewedGeneration<T>> {
  let request = args.request;
  let modelId: string | null = null;
  let tokens: AwareTokenUsage | null = null;
  let issues: string[] = [];
  // Ablated (eval only, ablation.ts): one attempt, no repair round, and a draft that
  // parses is accepted whatever its validation issues. `review` still runs because it
  // is also the parser; without it there is no value to return at all.
  const ablated = isAblated('generation_review');
  const maxAttempts = ablated ? 1 : 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    try {
      response = await args.provider.generate(request);
    } catch {
      return {
        value: null,
        issues: ['provider_error'],
        status: 'provider_error',
        attempts: attempt,
        modelId,
        tokens,
      };
    }
    modelId = response.modelId || modelId;
    if (response.usage) {
      tokens ??= { prompt: 0, completion: 0, total: 0, cacheRead: 0, cacheWrite: 0 };
      tokens.prompt += response.usage.promptTokens;
      tokens.completion += response.usage.completionTokens;
      tokens.total += response.usage.totalTokens;
      tokens.cacheRead = (tokens.cacheRead ?? 0) + (response.usage.cacheReadTokens ?? 0);
      tokens.cacheWrite = (tokens.cacheWrite ?? 0) + (response.usage.cacheWriteTokens ?? 0);
    }
    if (response.errorCode)
      return {
        value: null,
        issues: ['provider_error'],
        status: 'provider_error',
        attempts: attempt,
        modelId,
        tokens,
      };
    let reviewed: DraftReview<T>;
    try {
      reviewed = await args.review(response.text);
    } catch {
      return {
        value: null,
        issues: ['review_failed'],
        status: 'rejected',
        attempts: attempt,
        modelId,
        tokens,
      };
    }
    if (reviewed.value !== null && (reviewed.issues.length === 0 || ablated)) {
      return { ...reviewed, status: 'accepted', attempts: attempt, modelId, tokens };
    }
    issues = reviewed.issues.slice(0, 12).map((issue) => issue.slice(0, 160));
    if (attempt === maxAttempts) break;
    request = {
      ...args.request,
      messages: [
        ...args.request.messages,
        { role: 'assistant', content: response.text.slice(0, 6000) },
        {
          role: 'user',
          content:
            'The draft failed these validation checks: ' +
            JSON.stringify(issues) +
            '. Return a repaired draft in the same JSON format for the original request. ' +
            'Use only the original supplied facts and supported controls. Keep unknowns unknown. ' +
            'Do not add permissions, execute actions, invent values, or change the supplied data.',
        },
      ],
    };
  }
  return { value: null, issues, status: 'rejected', attempts: maxAttempts, modelId, tokens };
}
