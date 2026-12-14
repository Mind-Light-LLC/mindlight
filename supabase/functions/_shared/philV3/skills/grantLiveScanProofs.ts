/**
 * The 990-PF proof pass of the live grant scan.
 *
 * After the web has verified a set of fresh opportunities, look each funder up
 * in its own filing and attach what Part XV shows. Bounded, concurrent, and
 * fail-soft by construction: a funder that does not resolve, is not e-filed, or
 * whose fetch fails contributes nothing, and the scan answers exactly as it did
 * before this pass existed.
 *
 * Kept out of grantLiveScan.ts so that file stays under the modularity cap.
 * No `any`. No em dashes.
 */

import type { GrantLiveScanPort } from './grantLiveScan.port.ts';
import type { VerifiedLiveScanRow, LiveScanEnvGetter } from './grantLiveScan.io.ts';
import type { CandidateFacts, OrgFitProfile } from './grantDiscoveryLadder.io.ts';
import { EMPTY_FACTS } from './grantDiscoveryLadder.io.ts';
import {
  buildFoundationProof,
  isFoundationProofEnabled,
  MAX_PROOF_LOOKUPS,
  proofToFacts,
  type FoundationProof,
} from './grantFoundationProof.io.ts';

export interface ProofPassResult {
  proofsByUrlKey: Map<string, FoundationProof>;
  /** The facts map with each proven row's facts enriched from its filing. */
  facts: Map<string, CandidateFacts>;
  /** How many distinct funders were looked up, for the receipt. */
  lookedUp: number;
}

function funderKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Prove up to MAX_PROOF_LOOKUPS distinct funders among the fresh rows. Rows
 * sharing a funder share its proof. The facts map passed in is not mutated.
 */
export async function runFoundationProofPass(args: {
  port: GrantLiveScanPort;
  env: LiveScanEnvGetter;
  fresh: readonly VerifiedLiveScanRow[];
  facts: ReadonlyMap<string, CandidateFacts>;
  org: OrgFitProfile;
}): Promise<ProofPassResult> {
  const facts = new Map(args.facts);
  const proofsByUrlKey = new Map<string, FoundationProof>();
  if (!isFoundationProofEnabled(args.env) || typeof args.port.proveFoundation !== 'function') {
    return { proofsByUrlKey, facts, lookedUp: 0 };
  }

  // Distinct funders, in row order, bounded.
  const funders = new Map<string, string>();
  for (const row of args.fresh) {
    const key = funderKey(row.funderName);
    if (!key || funders.has(key)) continue;
    funders.set(key, row.funderName);
    if (funders.size >= MAX_PROOF_LOOKUPS) break;
  }

  const prove = args.port.proveFoundation.bind(args.port);
  const settled = await Promise.allSettled(
    [...funders.entries()].map(async ([key, name]) => ({ key, source: await prove(name) })),
  );

  const proofByFunder = new Map<string, FoundationProof>();
  for (const outcome of settled) {
    if (outcome.status !== 'fulfilled' || !outcome.value.source) continue;
    proofByFunder.set(outcome.value.key, buildFoundationProof(outcome.value.source, args.org));
  }

  for (const row of args.fresh) {
    const proof = proofByFunder.get(funderKey(row.funderName));
    if (!proof) continue;
    proofsByUrlKey.set(row.urlKey, proof);
    facts.set(row.urlKey, proofToFacts(facts.get(row.urlKey) ?? EMPTY_FACTS, proof));
  }

  return { proofsByUrlKey, facts, lookedUp: funders.size };
}
