/**
 * Giving Map surfaces (Edge / Deno runtime). Route id stays `discovery-map`.
 *
 * FOUNDER DECISION 2026-07-28: **the Giving Map is a write surface.** This
 * resolves a live contradiction between two registries that stated opposite
 * things about the same product area: `PHIL_FEATURE_ACCESS['discovery-map']`
 * declared `writes: []` while `world-model/registry/writeCapabilities.ts`
 * defines three real Discovery Map write capabilities with working handlers.
 * The capabilities win; the empty list was the stale side.
 *
 * DRIFT THIS FILE RECORDS: the Giving Map tab was reconnected to the client nav
 * on 2026-07-23 and the workspace atlas was never updated to match. Because
 * `NAVIGATE_USER_TARGETS` is the INTERSECTION of the atlas and the LAM navigate
 * catalog, Phil cannot currently stage a navigation to the Giving Map even
 * though the catalog accepts the target. `visible` and `navigable` below record
 * the product's truth, so the surface-registry tests surface the gap rather
 * than inheriting it.
 *
 * All three writes are levelled `approve`, not `auto`: each one changes what
 * the public sees. Outward-facing changes get a human click even though they
 * are individually reversible.
 *
 * Deliberately ABSENT: the broader presence draft (name, tagline, sidebar
 * summary, service geography, socials, logo) and the pin publish toggle are
 * real product capabilities with no governed Phil action behind them today.
 * Declaring action ids that no executor answers would make this registry
 * aspirational, which is the failure mode it exists to end. They arrive with
 * Track C4, as reviewed entries with real handlers.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';

export const MAP_SURFACES: readonly PlatformSurface[] = [
  surface('discovery-map', {
    label: 'Giving Map',
    line: "The organization's presence on the public giving map: the public profile shown to visitors, the map pin itself, and which programs and campaigns appear alongside it.",
    visible: true,
    navigable: true,
    read: 'full',
    // Writes hang off the sub-tab they actually live on, never restated here:
    // action ids are unique across the whole registry so the flat
    // `surfaceWriteLevel` lookup can never become order-dependent.
    writes: [],
  }),

  /**
   * THE THREE SUB-TABS MIRROR `discoveryMapTabGroups.ts` BY ID, since 2026-09-02
   * (cell D1.5b). Until then this file declared `discovery-map:discovery-map`,
   * `discovery-map:programs` and `discovery-map:campaigns` as navigable, three
   * ids the client retired on 2026-08-05 (Programs and Campaigns became
   * per-record switches inside the Public Profile composer; the pin editor was
   * renamed Live Map), so Phil could stage a navigation to any of them and the
   * body would clamp it onto Live Map. A target the body cannot honor is a
   * catalog lie, and `workspaceRegistry.navigable.test.ts` now fails on one.
   *
   * The writes moved with their controls, not with their old names: the two
   * per-record visibility toggles live on the Public Profile composer's
   * settings rail, and the whole-org publish switch lives on the Live Map
   * editor. All three stay `confirm` and stay under this tab.
   */
  surface('discovery-map:live-map', {
    label: 'Live Map',
    line: "The organization's own pin and locations on the public map, and whether that presence is switched on.",
    visible: true,
    navigable: true,
    read: 'full',
    // set_public_context_enabled is declared in lam/tools/orgPeople.ts.
    writes: [],
  }),

  surface('discovery-map:public-profile', {
    label: 'Public Profile',
    line: 'The public-facing profile a visitor sees: identity, mission summary, contact details, service geography, appearance, and which programs and campaigns appear on it.',
    visible: true,
    navigable: true,
    read: 'full',
    // The program and campaign visibility writes are declared in
    // lam/tools/programs.ts and lam/tools/campaigns.ts.
    writes: [],
  }),

  surface('discovery-map:media-library', {
    label: 'Media Library',
    line: "The organization's photos and films, shelved by the door they came through.",
    visible: true,
    navigable: true,
    // No read verb exists for the library yet, so no read scope is promised:
    // a declared affordance with nothing behind it is the failure the
    // read-scope parity gate exists to name.
    read: 'none',
    writes: [],
  }),
];
