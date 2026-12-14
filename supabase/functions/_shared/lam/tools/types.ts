/**
 * One declaration per Phil tool (cell F2 of the edit-records scope).
 *
 * Every staged tool Phil can propose is declared ONCE, in the file for its
 * area, as a `PhilToolDecl`. The shared lists other modules used to keep by
 * hand are now derived from these declarations:
 *
 *   card            the approval card title and destination (was `ACTION_META`)
 *   pillars         which router pillars offer it as a write (was the `writes`
 *                   half of `PILLAR_CANONICAL_TOOLS`)
 *   surface         the governed surface write it is reachable from (merged into
 *                   the surface registry `writes`)
 *   offered         add it to the bounded write set the production loop offers
 *   change          the "from -> to" approval card spec and the current-value
 *                   read behind it (was `CHANGE_SPECS` and `READERS`)
 *   capability      a new edit capability, registered into the write catalog
 *
 * Cell F3 adds the lists a staged tool must also appear in before its card
 * reaches the person and runs after approval (see `derived/lists.ts`):
 *
 *   (every decl)    the LAM allowlist `validateTaskAction` checks
 *   risk            the expected risk class (`riskPolicy`)
 *   stageTier       the relationship gate's staging floor (`relationshipToolGate`)
 *   pack            the tool pack that offers it (`toolPacks/packs.ts`)
 *   gate            the write gate's feature grant (`philCapabilityManifest`)
 *   keywords        words that rank it for a request inside its pillar (router)
 *
 * Every F3 field is optional and its default fails closed: a write that
 * commits on approve, staged only by tier 0, in no pack unless a pillar names
 * one, and denied by the write gate. Tools declared before F3 keep their
 * entries in the hand lists (`derived/preF3.ts` names them).
 *
 * So an area cell adds a tool by editing only its own area file. Pure data:
 * no I/O, no `any`, no em dashes.
 */

import type { Capability } from '../../world-model/registry/types.ts';
import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';
import type { PillarId } from '../../philV3/agent/pillarRouter.ts';
import type { SurfaceWrite } from '../../platform/surfaceTypes.ts';
import type { PackName } from '../../philV3/toolPacks/packs.ts';

export type ProjectedCardKind = 'form' | 'draft' | 'cta';

/** The approval card's title, domain, destination window and kind. */
export interface PhilToolCard {
  readonly title: string;
  readonly domain: string;
  readonly openTarget: string;
  readonly kind: ProjectedCardKind;
}

/** One edited value on a change card: its arg key, plain label, and wording. */
export interface PhilToolChangeField {
  readonly key: string;
  readonly label: string;
  readonly format: (value: ChangeScalar) => string;
}

/**
 * Where the current value lives. `idArg` names the arg holding the record id
 * (the read is then also constrained to the caller's org by `nonprofit_id`);
 * null means the row IS the caller's org (`nonprofits`, matched by id).
 * `columns` maps each edited arg key to its column.
 */
export interface PhilToolCurrentRead {
  readonly table: string;
  readonly idArg: string | null;
  readonly columns: Readonly<Record<string, string>>;
}

/** The "from -> to" card spec of an edit tool. */
export interface PhilToolChange {
  readonly fields: readonly PhilToolChangeField[];
  readonly unchanged: string;
  readonly current: PhilToolCurrentRead;
}

/** A governed surface write, minus the action id (which is the tool name). */
export type PhilToolSurfaceWrite = Omit<SurfaceWrite, 'action'> & { readonly surfaceId: string };

/** `commits_on_approve` writes on approval; `draft` only prepares text. */
export type PhilToolRisk = 'draft' | 'commits_on_approve';

/**
 * The seniority floor for staging: the highest (least senior) role tier that
 * may stage the tool (0 = ED or founder, 4 = staff). `unrestricted` adds no floor.
 */
export type PhilToolStageTier = 0 | 1 | 2 | 3 | 4 | 'unrestricted';

/** The write gate's grant: the `PHIL_FEATURE_ACCESS` feature and its level. */
export interface PhilToolGateGrant {
  readonly feature: string;
  readonly level: 'auto' | 'approve' | 'confirm';
}

export interface PhilToolDecl {
  readonly name: string;
  readonly card: PhilToolCard;
  readonly pillars?: readonly PillarId[];
  readonly offered?: boolean;
  readonly change?: PhilToolChange;
  readonly surface?: PhilToolSurfaceWrite;
  readonly capability?: Capability;
  /** Default `commits_on_approve`. */
  readonly risk?: PhilToolRisk;
  /** Default 0: only the most senior seats may stage it. */
  readonly stageTier?: PhilToolStageTier;
  /** Default: the pack of the first pillar that has one; none means never offered. */
  readonly pack?: PackName;
  /** Default none: the write gate denies the action. */
  readonly gate?: PhilToolGateGrant;
  /** Short lowercase words or phrases a request uses for this tool. */
  readonly keywords?: readonly string[];
}

/** Compact card constructor, so each declaration reads as one line. */
export function card(
  title: string,
  domain: string,
  openTarget: string,
  kind: ProjectedCardKind,
): PhilToolCard {
  return { title, domain, openTarget, kind };
}

/** Wording for a boolean visibility flag. */
export function shownOrHidden(value: ChangeScalar): string {
  return value === true ? 'Shown' : 'Hidden';
}
