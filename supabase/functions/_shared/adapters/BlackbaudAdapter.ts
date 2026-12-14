/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BlackbaudSkyAdapter, skyWalkWarnings } from './BlackbaudSkyAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { blackbaudSpec } from '../connectors/specs/blackbaud.ts';
import { mapBlackbaudConstituent, mapBlackbaudGift } from './mappers/crmMappers.ts';
import {
  aggregateGifts,
  constituentRow,
  donorLookup,
  donorRefForGift,
  giftRow,
  normalizeDonationStatus,
  type RowContext,
} from './mappers/rows.ts';

/**
 * BlackbaudAdapter: Raiser's Edge NXT (SKY API) connector over OAuth2.
 *
 * Two credentials are required: the org authorizes our free OAuth client app
 * (access/refresh tokens, stored encrypted per org) AND every SKY API call must
 * carry a platform subscription key (Bb-Api-Subscription-Key). Constituents and
 * gifts are normalized by the unit-tested mapBlackbaudConstituent / mapBlackbaudGift.
 *
 * The OAuth handshake, token refresh, subscription key and list paging moved to
 * BlackbaudSkyAdapter when Financial Edge NXT was added, because Blackbaud
 * exposes both products behind ONE developer app and one subscription key.
 * Nothing about this connector's behavior changed in that move.
 *
 * Fetching now goes through the shared connector runtime driven by
 * `specs/blackbaud.ts`: a full `limit`/`offset` walk per object, honouring
 * Retry-After on 429, backing off on a transient 5xx, and re-authorizing once on
 * a 401. What that replaced was a private loop that mentioned none of the three,
 * capped itself at 200 pages, and was called here with no `onPartial`, so both
 * the ceiling and any mid-walk stop were invisible to the sync run: a rate limit
 * on page three ended the walk with a partial donor list and reported success.
 * Those now arrive as `warnings` on the run.
 */
export class BlackbaudAdapter extends BlackbaudSkyAdapter {
  protected override provider = 'blackbaud' as const;
  protected override category = 'crm' as const;
  protected override productLabel = 'Blackbaud';
  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    return this.fullSync(params);
  }

  async fullSync(_params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.requireSyncableConnector();
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      // One authorize closure per walk (skyWalk builds its own), so each owns
      // its single re-auth rather than sharing one budget across both.
      const [constituentWalk, giftWalk] = await Promise.all([
        this.skyWalk(blackbaudSpec, 'constituents'),
        this.skyWalk(blackbaudSpec, 'gifts'),
      ]);
      const rawConstituents = constituentWalk.records as Record<string, unknown>[];
      const rawGifts = giftWalk.records as Record<string, unknown>[];

      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };

      const constituents = rawConstituents.map(mapBlackbaudConstituent);
      const gifts = rawGifts.map(mapBlackbaudGift);
      const donors = donorLookup(constituents);
      const byDonor = aggregateGifts(gifts);

      const contactRows = constituents.map((c) =>
        constituentRow(c, ctx, 'blackbaud', byDonor.get(c.external_id)),
      );
      const giftRows = gifts.map((g) =>
        giftRow(g, ctx, 'blackbaud', normalizeDonationStatus(g.status), donorRefForGift(g, donors)),
      );

      if (contactRows.length > 0) {
        const { error } = await this.supabase
          .from('crm_contacts')
          .upsert(contactRows, { onConflict: 'nonprofit_id, email' });
        if (error) console.error('[BlackbaudAdapter] contact upsert error:', error.message);
      }
      if (giftRows.length > 0) {
        const { error } = await this.supabase
          .from('donations')
          .upsert(giftRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
        if (error) console.error('[BlackbaudAdapter] gift upsert error:', error.message);
      }

      const warnings = [
        ...skyWalkWarnings('constituents', constituentWalk),
        ...skyWalkWarnings('gifts', giftWalk),
      ];

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { contacts: contactRows.length, donations: giftRows.length },
        ...(warnings.length > 0 ? { warnings } : {}),
      };
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }
}
