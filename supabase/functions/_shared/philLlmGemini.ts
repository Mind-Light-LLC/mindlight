/**
 * Retired legacy adapter slot; routes exclusively to Mind Light's AWS Sovereign
 * OpenAI-compatible endpoint after `assertSovereignUrlAllowed` verification.
 * Zero external vendor hosts or API keys. Strict Deno TypeScript, no `any`, no em dashes.
 */

import { assertSovereignUrlAllowed } from './baaSubprocessorFence.ts';
import {
  DEFAULT_SOVEREIGN_BASE_URL,
  DEFAULT_SOVEREIGN_ROUTER_MODEL,
  resolveSovereignBearerKey,
} from './sovereignAiTransport.ts';

function sovereignCompletionsEndpoint(): string {
  const base = (Deno.env.get('PHIL_OPENAI_BASE_URL') ?? DEFAULT_SOVEREIGN_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  const endpoint = `${base}/chat/completions`;
  assertSovereignUrlAllowed({ url: endpoint, hipaaOrConfidentialMode: true });
  return endpoint;
}

async function postSovereignPrompt(prompt: string, model = DEFAULT_SOVEREIGN_ROUTER_MODEL) {
  const endpoint = sovereignCompletionsEndpoint();
  const apiKey = resolveSovereignBearerKey();
  return await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
}

async function postSovereignSystemTurn(
  system: string,
  prompt: string,
  model = DEFAULT_SOVEREIGN_ROUTER_MODEL,
) {
  const endpoint = sovereignCompletionsEndpoint();
  const apiKey = resolveSovereignBearerKey();
  return await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  });
}

export const sovereignLegacyTransportProbes = {
  postSovereignPrompt,
  postSovereignSystemTurn,
} as const;
