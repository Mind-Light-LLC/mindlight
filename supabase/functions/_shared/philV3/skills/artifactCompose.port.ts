/**
 * Phil artifact-compose DB port (Edge / Deno runtime).
 *
 * The injectable seam for the ONE read these skills perform: how many records of
 * each evidence kind the org has. Tests inject a fake; the deployable entrypoint
 * injects `createArtifactComposePort(client)`.
 *
 * COUNTS, NOT ROWS, and that is a deliberate boundary rather than an
 * optimisation. The chat turn only needs to say which sections it can fill and
 * which it cannot, so it never has to hold a donation or an outcome. The records
 * themselves are resolved client-side by the evidence resolver at the moment the
 * document is composed, which is also where each cited sentence gets sealed
 * against the row it quotes. Pulling rows here would move donor and financial
 * data through a chat turn to answer a question that a `count` answers, and
 * would put unsealed org facts in front of a model.
 *
 * Every count is scoped by `nonprofit_id` in SQL. The port never leaks a raw DB
 * error. No cross-runtime import. No `any`. No em dashes.
 */

import type { EvidenceCounts } from './artifactCompose.io.ts';

/** The injectable port. The skills depend only on this interface. */
export interface ArtifactComposePort {
  /**
   * Count the org's records for each requested evidence kind.
   *
   * Kinds the caller does not ask for are absent from the result rather than
   * zero, so a template that requires nothing never triggers a query.
   */
  countEvidence(nonprofitId: string, kinds: readonly string[]): Promise<EvidenceCounts>;
}

/** Typed port failure carrying a fixed, non-sensitive message. */
export class ArtifactComposePortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactComposePortError';
  }
}

/**
 * Evidence kind -> table.
 *
 * Mirrors `EVIDENCE_DESCRIPTORS` in `src/api/domains/evidence/`, which this
 * runtime may not import, and the same map the template generator writes into
 * each skill contract's `sources`. `artifactCompose.test.ts` pins this against
 * the generated contracts, so a kind added to one and not the other fails a test
 * rather than shipping a skill that silently counts nothing.
 */
export const KIND_TABLES: Readonly<Record<string, string>> = {
  outcome: 'nonprofit_program_outcomes',
  program: 'nonprofit_programs',
  donation: 'donations',
  transaction: 'financial_transactions',
};

/** The minimal supabase-js surface this port needs. */
interface CountingClient {
  from(table: string): {
    select(
      columns: string,
      options: { count: 'exact'; head: true },
    ): {
      eq(column: string, value: string): PromiseLike<{ count: number | null; error: unknown }>;
    };
  };
}

export function createArtifactComposePort(client: CountingClient): ArtifactComposePort {
  return {
    async countEvidence(nonprofitId: string, kinds: readonly string[]): Promise<EvidenceCounts> {
      const wanted = [...new Set(kinds)].filter((kind) => kind in KIND_TABLES);
      const counts: Record<string, number> = {};

      // One count per kind, in parallel. `head: true` returns no rows at all, so
      // this stays a count even on an org with a hundred thousand transactions.
      await Promise.all(
        wanted.map(async (kind) => {
          const { count, error } = await client
            .from(KIND_TABLES[kind])
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId);
          if (error) {
            throw new ArtifactComposePortError(`Could not count ${kind} records for this org.`);
          }
          counts[kind] = count ?? 0;
        }),
      );

      return counts;
    },
  };
}
