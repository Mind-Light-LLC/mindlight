/**
 * The connector spec: one declarative file per integration.
 *
 * ── Why this exists ──────────────────────────────────────────────────────────
 *
 * A connector currently has to be kept in agreement across eight places: the
 * catalog row, `PROVIDER_DEFINITIONS`, the adapter class, the `AdapterFactory`
 * switch, the mappers, the Connect UI, the edge secrets, and the world-model
 * capability registry. Nothing checks that they agree, and on 2026-08-20 that
 * produced a Salesforce Connect button marked `live`, wired to a real adapter,
 * backed by no credentials, whose failure path only writes to the console.
 * Seven of the eight places said yes. The eighth was never asked.
 *
 * The spec is the one place. Everything else is derived from it or checked
 * against it.
 *
 * ── Why the shape is data and not a class ────────────────────────────────────
 *
 * Thirteen provider adapters currently total 3,816 lines, averaging 294 each,
 * and all thirteen re-implement upsert. Four of them do not page at all
 * (`SalesforceAdapter` issues `LIMIT 500` with no cursor loop, `BloomerangAdapter`
 * requests `take=100` and stops, `DonorPerfectAdapter` and the legacy
 * `BlackbaudAdapter` have no paging idiom), so a full sync silently truncates.
 * None of the fourteen handles a 429.
 *
 * Those are not fourteen separate mistakes. They are one mistake made fourteen
 * times, because paging and retry were each author's private problem. A spec
 * that describes the endpoint rather than implementing the fetch moves that
 * problem into a transport runtime where it is solved once. At 99 connectors
 * the difference between contributing code and contributing data is roughly
 * 29,000 lines.
 *
 * The runtimes themselves are a separate cell. This file is the contract they
 * will read.
 */

/**
 * How a connector is reached. Decides which transport runtime executes it, and
 * therefore who owns paging, retry and checkpointing.
 *
 * The four classes come from surveying what the sector's systems of record
 * actually expose: only two of the six major case-management platforms have a
 * modern API, so a design that assumes REST fails on four of six.
 */
export type ConnectorTransport =
  /** OAuth2 authorization code, refreshed. Apricot, Salesforce, QuickBooks. */
  | 'rest_oauth'
  /** A key the org pastes. Bloomerang, DonorPerfect, Neon, Kindful, LGL. */
  | 'rest_api_key'
  /** A mandated export format. HUD HMIS CSV/XML, which every HMIS must emit. */
  | 'standard_file'
  /** Read-only ODBC against an on-premise database. Primarius. */
  | 'odbc'
  /** The org schedules a report onto an SFTP or mailbox we watch. The backstop. */
  | 'operator_drop'
  /** Portal credentials encrypted in the connector vault for Phil's browser runner. */
  | 'browser_login';

/**
 * How a list endpoint pages. `none` is a claim that the endpoint is unpaged.
 *
 * `next_url` is for vendors that answer with a ready-made URL for the next
 * page rather than a token to append (Salesforce's `{done, records,
 * nextRecordsUrl}` is the motivating case). The other styles emit query
 * parameters; this one cannot, because the vendor already built the whole
 * request. The runtime follows the URL verbatim, resolved against the
 * endpoint's base, and the walk ends when the field is absent.
 */
export interface PageSpec {
  style: 'cursor' | 'offset' | 'page' | 'next_url' | 'none';
  /** Query parameter carrying the cursor / offset / page number. */
  param?: string;
  /** Query parameter carrying the page size. */
  sizeParam?: string;
  /** Page size to request. The runtime caps this. */
  size?: number;
  /**
   * For `page` style only: the number the vendor gives its FIRST page. Defaults
   * to 1, which is what most vendors do. Neon CRM v2 numbers `currentPage` from
   * 0, and before this field existed the runtime had no way to say so: `offset`
   * emits the count of records already taken, not a page index, so declaring it
   * for a zero-based vendor would have asked for `currentPage=200` as page two.
   */
  firstPage?: 0 | 1;
  /**
   * Dotted path to the next cursor in the response body. For `next_url` it
   * names the field carrying the vendor's next-page URL (absolute or
   * instance-relative), e.g. Salesforce's `nextRecordsUrl`.
   */
  cursorPath?: string;
  /**
   * Where a `cursor` walk gets its next cursor. Defaults to `body_path`, which
   * reads `cursorPath` out of the response.
   *
   * `last_item_id` is for vendors whose cursor is not in the body at all: it is
   * the LAST RECORD'S OWN ID, echoed back on the next request. Stripe is the
   * motivating case (`starting_after=<id of the last object>`), and no
   * combination of the other fields could describe it, because `cursorPath`
   * assumes the response names its own continuation. Declaring `style: 'none'`
   * instead would have been a lie about a paged endpoint, which is the exact
   * failure `page` is a required field to prevent.
   */
  cursorFrom?: 'body_path' | 'last_item_id';
  /**
   * Dotted path to the boolean that says another page exists. Required with
   * `cursorFrom: 'last_item_id'`, because a cursor derived from the records
   * themselves is always present and therefore cannot signal the end;
   * something else has to. Stripe's is `has_more`.
   */
  morePath?: string;
}

/** One list endpoint on the vendor's API, described rather than implemented. */
export interface EndpointSpec {
  /** Path relative to the connector's base URL. */
  path: string;
  /** How to walk past the first page. Required: omitting it is how syncs truncate. */
  page: PageSpec;
  /** Dotted path to the array of records in the response body. */
  itemsPath?: string;
  /**
   * Vendor field carrying a last-modified timestamp. Its presence is what makes
   * `incrementalSync` possible; without it the runtime can only do a full sync.
   */
  since?: string;
}

/**
 * How one canonical entity is built from one endpoint.
 *
 * Every canonical field for the entity must be carried by `map`, by
 * `transforms`, or by both together, or else declared in `unmapped`, and never
 * carried and unmapped at once. Silence is rejected at authoring time, which is
 * the honesty rule stated in NONPROFIT_CANONICAL_MODEL.md applied to the
 * connector path: fidelity may be partial, loss may not be silent.
 *
 * `map` and `transforms` may name the same field, and money always should: the
 * path says WHERE the vendor keeps the value and the transform says WHICH UNIT
 * it arrives in (`parseAmount` for dollars, `minorUnitsToMajor` for cents; the
 * canonical unit is dollars, see `transforms.ts`). Before T296 a field could sit
 * in only one of the two, so a transform could read nothing but its own
 * canonical name, and Kindful's `amount_in_cents` or Blackbaud's `amount.value`
 * could not be given a unit at all.
 */
export interface EntityMapSpec {
  /** Key into the spec's `endpoints`. */
  from: string;
  /** Canonical field to dotted source path. */
  map?: Record<string, string>;
  /**
   * Canonical field to the name of a shared transform in `transforms.ts`. The
   * transform reads the field's `map` path when it has one, and otherwise the
   * canonical name itself (`transformInput` in `adapters/specDrivenMapping.ts`).
   */
  transforms?: Record<string, string>;
  /** Canonical field to the reason it carries no value. Must be a real sentence. */
  unmapped?: Record<string, string>;
}

/** How Phil answers "is this stale, and can you go look?" for this connector. */
export interface FreshnessSpec {
  probe: 'max_updated_at';
  /** Key into the spec's `entities`. */
  entity: string;
  /** How old our copy may be before a read is treated as stale. */
  ttlMinutes: number;
}

/**
 * How an org's pasted credentials become request headers.
 *
 * ── Why this is data and not a function ──────────────────────────────────────
 *
 * Every `rest_api_key` adapter today builds its own headers inline:
 * `{ 'X-API-KEY': apiKey }` in Bloomerang, `Basic btoa(orgId:apiKey)` in Neon,
 * a bearer in HubSpot. Three lines each, written thirteen times, and each one
 * is the only place that knows which stored field carries the key. A connector
 * that describes the shape instead lets one runtime build the request, which is
 * what makes connector 14 a spec rather than a class.
 *
 * `from`, `user` and `pass` name FIELDS IN THE STORED CREDENTIAL BAG (the keys
 * `BaseAdapter.saveCredentials` wrote, e.g. `apiKey`, `orgId`), never values and
 * never environment variable names. Nothing in this file ever holds a secret.
 */
export type ConnectorAuth =
  /** A named header, e.g. `X-API-Key: <apiKey>`. Bloomerang, Kindful. */
  | { style: 'header'; header: string; from: string }
  /** `Authorization: Bearer <token>`. The common case for pasted keys. */
  | { style: 'bearer'; from: string }
  /** `Authorization: Basic base64(user:pass)`. Neon's org id plus API key. */
  | { style: 'basic'; user: string; pass: string };

/** The whole of a connector, minus its recorded fixtures. */
export interface ConnectorSpec {
  slug: string;
  name: string;
  vendor?: string;
  transport: ConnectorTransport;
  /**
   * Absolute base URL every endpoint path resolves against.
   *
   * Optional because the three specs written before the spec-driven adapter
   * existed carry their base URL in the hand-written adapter that consumes
   * them. A spec that declares `auth` must declare this too: a runtime that can
   * build the credentials but not the address executes nothing.
   */
  baseUrl?: string;
  /**
   * How the org's stored credentials become request headers.
   *
   * Present means `SpecDrivenAdapter` can execute this connector with no
   * provider-specific code. Absent means a hand-written adapter still owns the
   * request, which is true of every connector predating that adapter.
   */
  auth?: ConnectorAuth;
  /**
   * Credential NAMES only, never values. This is the single human surface:
   * `connector:creds` reads these, checks the live secret store by name, and
   * prints exactly what is missing.
   */
  credentials: string[];
  endpoints: Record<string, EndpointSpec>;
  entities: Record<string, EntityMapSpec>;
  /**
   * Why this connector maps to NO canonical entity, when that is the truth.
   *
   * ── Why this field exists ────────────────────────────────────────────────
   *
   * `CANONICAL_SCHEMA_SPEC` is fundraising, delivery and grants shaped:
   * constituent, gift, client, service episode, grant application. It has no
   * ledger object, because until 2026-08-27 it had no non-fundraising object at
   * all and the delivery half that was added is about the WORK, not the money.
   *
   * A bank feed has neither. Plaid returns bank ledger lines (rent, payroll, a
   * deposit whose payer it cannot name) which this product writes to
   * `financial_transactions` and never to a canonical table. Every entity key
   * `defineConnector` accepts would be a false statement about them, and the
   * loudest one is `gift`: a deposit is not a donation, and filing it as one
   * would put payroll reimbursements into fundraising totals. Blackbaud
   * Financial Edge is the same shape.
   *
   * `entities` being REQUIRED and non-empty left such a connector two ways to
   * ship, and both were dishonest: pick the least wrong canonical entity, or
   * have no spec at all, in which case nothing declares its endpoints, its
   * paging or its credential names, and `connector:creds` cannot check them.
   * This is the third way, and it is the one K3 already implies: fidelity may be
   * partial, loss may not be SILENT. So the loss gets stated.
   *
   * It is not a way to skip the completeness rule. A spec that declares this may
   * declare no entities at all, so it can never be used to omit one awkward
   * field from an entity that does map; and `SpecDrivenAdapter` refuses such a
   * spec outright, because an adapter whose whole job is projecting entities has
   * nothing to do with a connector that has none.
   */
  noCanonicalEntities?: string;
  /**
   * Canonical write operations this connector can push out. Absent means
   * read-only, which is the honest default and the state of most providers.
   */
  writeOperations?: string[];
  freshness?: FreshnessSpec;
}
