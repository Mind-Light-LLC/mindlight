/**
 * Connector readiness, derived from evidence rather than declared by a human.
 *
 * ── The bug this replaces ────────────────────────────────────────────────────
 *
 * `src/config/integrations/rows/*.ts` carries a hand-written `status: 'live'`.
 * On 2026-08-20 Salesforce carried it while `SALESFORCE_CLIENT_ID` and
 * `SALESFORCE_CLIENT_SECRET` were both absent from the secret store, so the
 * Connect button called an auth endpoint that could not return a URL. Its
 * failure branch only calls `console.error`, so the button was a silent no-op:
 * a user clicked Connect and nothing happened, forever, with no error surfaced
 * anywhere.
 *
 * The catalog was not lying. It was answering a different question than the one
 * a user asks by clicking. "Have we built this" was true. "Can this succeed
 * right now" was false, and nothing in the repo computed the second one.
 *
 * So readiness is computed from four pieces of evidence and `live` requires all
 * four. There is no way to assert it. A connector becomes live by becoming
 * ready, and stops being live the moment any leg fails, including a credential
 * that was rotated away.
 *
 * Kept pure and free of I/O so the gate, the UI and the tests all read the same
 * function, and so the table below can be exercised without a secret store.
 */

export type ConnectorReadiness =
  /** All four legs hold. The Connect button can succeed. */
  | 'live'
  /** Built, but something concrete is missing. `reasons` names it. */
  | 'blocked'
  /** No spec. Catalogued as a tool the org may run, with no adapter claimed. */
  | 'unbuilt';

export interface ReadinessEvidence {
  /** A validated spec exists for this slug. */
  specPresent: boolean;
  /** The transport runtime can resolve an implementation for it. */
  adapterRegistered: boolean;
  /** Credential names the spec declares that the secret store does not hold. */
  credentialsMissing: readonly string[];
  /**
   * Whether the shared conformance suite passed.
   *
   * `null` means it was not evaluated on this run, which is NOT the same as
   * passing. An unevaluated suite blocks, because "we did not check" reading as
   * "it works" is the exact failure `security-truth.md` was written about.
   */
  contractGreen: boolean | null;
  /** Every canonical field of every declared entity is accounted for. */
  mappingComplete: boolean;
}

export interface ReadinessVerdict {
  status: ConnectorReadiness;
  /** Empty when live. Otherwise one plain sentence per failing leg. */
  reasons: string[];
}

/**
 * Decide whether a connector can succeed right now.
 *
 * Order matters only for readability; every failing leg is reported, so one
 * pass tells an author everything that stands between here and live.
 */
export function computeReadiness(evidence: ReadinessEvidence): ReadinessVerdict {
  if (!evidence.specPresent) {
    return {
      status: 'unbuilt',
      reasons: ['no connector spec exists for this slug'],
    };
  }

  const reasons: string[] = [];

  if (!evidence.adapterRegistered) {
    reasons.push('the transport runtime has no implementation registered for this connector');
  }

  const missing = evidence.credentialsMissing ?? [];
  if (missing.length > 0) {
    reasons.push(
      missing.length === 1
        ? `the credential ${missing[0]} is not set`
        : `${missing.length} credentials are not set: ${missing.join(', ')}`,
    );
  }

  if (evidence.contractGreen === false) {
    reasons.push('the shared conformance suite is failing');
  } else if (evidence.contractGreen === null) {
    reasons.push('the shared conformance suite has not been run, so it cannot count as passing');
  }

  if (!evidence.mappingComplete) {
    reasons.push('at least one canonical field is neither mapped nor declared unmapped');
  }

  return reasons.length === 0 ? { status: 'live', reasons: [] } : { status: 'blocked', reasons };
}

/**
 * One line per connector, for the gate's report and the credential doctor.
 *
 * Deliberately prints names and never values: the whole point of the credential
 * leg is that it can be checked without anything holding a secret.
 */
export function formatReadinessLine(slug: string, verdict: ReadinessVerdict): string {
  const label = verdict.status.toUpperCase().padEnd(8);
  if (verdict.status === 'live') return `${label} ${slug}`;
  return `${label} ${slug}\n${verdict.reasons.map((r) => `           - ${r}`).join('\n')}`;
}
