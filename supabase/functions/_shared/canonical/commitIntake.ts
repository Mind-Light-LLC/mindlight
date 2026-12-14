/**
 * Commit a canonical CSV intake plan to finance-orchestrator and program tables.
 * Pure mapping layer: planIntake + runIntake output -> upsert payloads across
 * the Nonprofit Canonical Model (fundraising, grants, events, volunteering,
 * service delivery, chart of accounts, and general ledger entries).
 *
 * What reaches raw_data, and what never does. The intake keeps every column no
 * profile reads, verbatim, in `record.unmapped`, so a plan under review can
 * show what did not fit. Those values are not stored: a donor export carries
 * whatever custom fields the org added (gender, religion, a Social Security
 * number, a bank account) and a payroll-shaped file carries pay and tax, none
 * of which a mapping imports. So every target payload keeps the mapped values
 * (`canonical`), the source, and the NAMES of the file's unmapped columns
 * (`unmapped_columns`), never a value from one.
 *
 * The names are the file's, identical on every record it produces. A per-row
 * list would say which of a person's cells were filled, and in a sparse column
 * ("HIV Status", "Criminal Record") that alone discloses.
 *
 * `canonical` is stored as mapped. A mapped field whose name or source header
 * reads as sensitive is named in `sensitiveMapped` (sensitiveNames.ts), so a
 * profile cannot route one into stored values silently; the mapping is not
 * changed here. No top-level `external_id` on donor raw_data either:
 * pledgeSync.ts matches crm_contacts on raw_data.external_id without regard to
 * source.
 */
import {
  ALL_PROFILES,
  CRM_PROFILES,
  planIntake,
  runIntake,
  selectProfile,
  type CanonicalRecord,
  type ConnectorProfile,
  type IntakePlan,
} from './mod.ts';
import { sensitiveMappedFields, type SensitiveMapping } from './sensitiveNames.ts';
import {
  auctionLotToRow,
  engagementToRow,
  inventoryFlowToRow,
  noteToRow,
  organizationToRow,
  pledgeToRow,
  recurringGiftToRow,
  registrationToRow,
} from './commitIntakeExtended.ts';

/**
 * Default profile search order: CRM_PROFILES first (preserving deterministic
 * precedence for donor/gift exports), followed by every remaining authored
 * profile across books, grants, events, casework, food banks, and volunteering.
 */
const DEFAULT_COMMIT_PROFILES: readonly ConnectorProfile[] = [
  ...CRM_PROFILES,
  ...ALL_PROFILES.filter((profile) => !CRM_PROFILES.includes(profile)),
];

export interface CanonicalCommitInput {
  provider: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
  /**
   * Optional explicit profile (for example a human-confirmed profile compiled
   * via `compileModelProfile` for an arbitrary custom spreadsheet).
   */
  profile?: ConnectorProfile;
  /**
   * Optional candidate profile list. Defaults to `DEFAULT_COMMIT_PROFILES`
   * (`CRM_PROFILES` followed by the rest of `ALL_PROFILES`).
   */
  profiles?: readonly ConnectorProfile[];
}

export interface CanonicalCommitPayload {
  donor?: Record<string, unknown>;
  organization?: Record<string, unknown>;
  transaction?: Record<string, unknown>;
  pledge?: Record<string, unknown>;
  recurringGift?: Record<string, unknown>;
  fundraisingDimensions?: Array<Record<string, unknown>>;
  grant?: Record<string, unknown>;
  event?: Record<string, unknown>;
  registration?: Record<string, unknown>;
  auctionLot?: Record<string, unknown>;
  volunteerHour?: Record<string, unknown>;
  serviceEvent?: Record<string, unknown>;
  inventoryFlow?: Record<string, unknown>;
  engagement?: Record<string, unknown>;
  note?: Record<string, unknown>;
  chartAccount?: Record<string, unknown>;
  ledgerTransaction?: Record<string, unknown>;
}

export interface CanonicalCommitResult {
  plan: IntakePlan;
  payloads: CanonicalCommitPayload[];
  rejected: Array<{ rowIndex: number; object: string; reason: string }>;
  /** Mapped fields stored in `canonical` whose name or source header reads as sensitive. */
  sensitiveMapped: SensitiveMapping[];
}

/** Objects whose mapped values reach stored `canonical` payloads. A campaign keeps only its name. */
const STORED_OBJECTS: ReadonlySet<string> = new Set([
  'person',
  'organization',
  'gift',
  'pledge',
  'recurring_gift',
  'grant',
  'event',
  'registration',
  'auction_lot',
  'volunteer_shift',
  'service_delivery',
  'inventory_flow',
  'engagement',
  'note',
  'account',
  'ledger_entry',
]);

/** What a row keeps beside its columns: mapped values, the source, unmapped column names. */
function storedRaw(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  return { canonical: record.values, unmapped_columns: unmappedColumns, source: record.source };
}

function personToDonor(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  const externalId = String(record.external_id);
  return {
    first_name: v.first_name ?? '',
    last_name: v.last_name ?? '',
    email: v.email ?? '',
    phone: v.phone ?? null,
    org_name: v.org_name ?? v.full_name ?? null,
    company_name: v.org_name ?? null,
    notes_summary: null,
    tags: Array.isArray(v.tags) ? v.tags : [],
    identities: [
      {
        external_id: externalId,
        external_type: 'contact',
        is_primary_identity: true,
        raw_data: { unmapped_columns: unmappedColumns },
      },
    ],
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: v.updated_at ?? v.created_at ?? null,
  };
}

function giftToTransaction(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    amount: Number(v.amount ?? 0),
    currency: v.currency ?? 'usd',
    status: 'completed',
    external_id: String(record.external_id),
    message: v.appeal ?? v.fund ?? 'Canonical import',
    created_at: v.received_at ?? new Date().toISOString(),
    campaign: v.campaign ?? null,
    fund: v.fund ?? null,
    appeal: v.appeal ?? null,
    payment_method: v.payment_method ?? null,
    gift_type: v.kind ?? null,
    person_external_id: v.person_id ? String(v.person_id) : null,
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: v.received_at ?? null,
  };
}

function grantToGrantRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  const requested =
    v.amount_requested !== undefined && v.amount_requested !== null
      ? Number(v.amount_requested)
      : v.amount_awarded !== undefined && v.amount_awarded !== null
        ? Number(v.amount_awarded)
        : null;
  return {
    external_id: String(record.external_id),
    funder_name: String(v.funder_name ?? 'Unknown Funder'),
    grant_name: v.funder_name ? String(v.funder_name) : null,
    title: v.funder_name ? String(v.funder_name) : null,
    amount_requested: requested,
    status: v.status ? String(v.status) : 'researching',
    deadline: v.report_due_at ?? v.submitted_at ?? null,
    project_period_start: v.period_start ?? null,
    project_period_end: v.period_end ?? null,
    extracted_data: storedRaw(record, unmappedColumns),
    raw_data: storedRaw(record, unmappedColumns),
  };
}

function eventToEventRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    title: String(v.name ?? 'Untitled Event'),
    event_date: String(v.starts_at ?? new Date().toISOString()),
    end_time: v.ends_at ? String(v.ends_at) : null,
    venue: v.venue ? String(v.venue) : null,
    budget: v.goal_amount !== undefined && v.goal_amount !== null ? Number(v.goal_amount) : null,
    actual_revenue:
      v.gross_revenue !== undefined && v.gross_revenue !== null ? Number(v.gross_revenue) : null,
    current_attendees:
      v.attendee_count !== undefined && v.attendee_count !== null ? Number(v.attendee_count) : null,
    event_metadata: storedRaw(record, unmappedColumns),
    raw_data: storedRaw(record, unmappedColumns),
  };
}

function volunteerShiftToHourRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    date: String(v.started_at ?? new Date().toISOString()),
    hours: Number(v.hours ?? 0),
    description: v.role ?? v.program_name ?? null,
    status: v.status ? String(v.status) : 'served',
    person_external_id: v.person_id ? String(v.person_id) : null,
    raw_data: storedRaw(record, unmappedColumns),
  };
}

function serviceDeliveryToEventRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    occurred_at: String(v.occurred_at ?? new Date().toISOString()),
    service_label: String(v.service_type ?? 'Service Delivery'),
    quantity: Number(v.quantity ?? 1),
    unit: v.unit ? String(v.unit) : null,
    person_external_id: v.person_id ? String(v.person_id) : null,
    program_name: v.program_name ? String(v.program_name) : null,
    source_record_id: String(record.external_id),
    source_system: record.source,
    data: storedRaw(record, unmappedColumns),
    raw_data: storedRaw(record, unmappedColumns),
  };
}

function accountToChartAccountRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    name: String(v.name ?? 'Unnamed Account'),
    account_number: v.number ? String(v.number) : null,
    account_type: v.account_type ? String(v.account_type) : null,
    fund_type: v.restriction ? String(v.restriction) : 'unrestricted',
    is_active: typeof v.is_active === 'boolean' ? v.is_active : true,
    source: record.source,
    source_system: record.source,
    source_record_id: String(record.external_id),
    raw_data: storedRaw(record, unmappedColumns),
  };
}

function ledgerEntryToTransactionRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    transaction_date: String(v.posted_at ?? new Date().toISOString()),
    amount: Number(v.amount ?? 0),
    account_name: v.account_name ? String(v.account_name) : null,
    transaction_type: v.entry_type ? String(v.entry_type) : 'expense',
    function_type: v.functional_class ? String(v.functional_class) : null,
    fund_type: v.fund ? String(v.fund) : null,
    program_area: v.program_name ? String(v.program_name) : null,
    vendor_name: v.counterparty_name ? String(v.counterparty_name) : null,
    memo: v.memo ? String(v.memo) : null,
    currency: v.currency ? String(v.currency) : 'USD',
    source: record.source,
    raw_data: storedRaw(record, unmappedColumns),
  };
}

export function buildCanonicalCommit(input: CanonicalCommitInput): CanonicalCommitResult {
  const headers = input.headers.filter((h) => typeof h === 'string' && h.trim().length > 0);
  const candidateProfiles = input.profile
    ? [input.profile]
    : (input.profiles ?? DEFAULT_COMMIT_PROFILES);
  const plan = planIntake(headers, candidateProfiles);
  const profile = input.profile ?? selectProfile(candidateProfiles, headers);
  const intake = runIntake(input.rows, plan, profile, input.provider);
  const unmappedColumns = [...plan.unmappedHeaders];
  const stored = plan.objects.filter((o) => o.usable && STORED_OBJECTS.has(o.object));

  const payloads: CanonicalCommitPayload[] = [];

  for (const record of intake.records) {
    switch (record.object) {
      case 'person':
        payloads.push({ donor: personToDonor(record, unmappedColumns) });
        break;
      case 'organization':
        payloads.push({ organization: organizationToRow(record, unmappedColumns) });
        break;
      case 'gift':
        payloads.push({ transaction: giftToTransaction(record, unmappedColumns) });
        break;
      case 'pledge':
        payloads.push({ pledge: pledgeToRow(record, unmappedColumns) });
        break;
      case 'recurring_gift':
        payloads.push({ recurringGift: recurringGiftToRow(record, unmappedColumns) });
        break;
      case 'campaign':
        if (record.values.name) {
          payloads.push({
            fundraisingDimensions: [
              {
                dimension_type: 'campaign',
                name: String(record.values.name),
                external_id: `campaign:${String(record.values.name)}`,
              },
            ],
          });
        }
        break;
      case 'grant':
        payloads.push({ grant: grantToGrantRow(record, unmappedColumns) });
        break;
      case 'event':
        payloads.push({ event: eventToEventRow(record, unmappedColumns) });
        break;
      case 'registration':
        payloads.push({ registration: registrationToRow(record, unmappedColumns) });
        break;
      case 'auction_lot':
        payloads.push({ auctionLot: auctionLotToRow(record, unmappedColumns) });
        break;
      case 'volunteer_shift':
        payloads.push({ volunteerHour: volunteerShiftToHourRow(record, unmappedColumns) });
        break;
      case 'service_delivery':
        payloads.push({ serviceEvent: serviceDeliveryToEventRow(record, unmappedColumns) });
        break;
      case 'inventory_flow':
        payloads.push({ inventoryFlow: inventoryFlowToRow(record, unmappedColumns) });
        break;
      case 'engagement':
        payloads.push({ engagement: engagementToRow(record, unmappedColumns) });
        break;
      case 'note':
        payloads.push({ note: noteToRow(record, unmappedColumns) });
        break;
      case 'account':
        payloads.push({ chartAccount: accountToChartAccountRow(record, unmappedColumns) });
        break;
      case 'ledger_entry':
        payloads.push({ ledgerTransaction: ledgerEntryToTransactionRow(record, unmappedColumns) });
        break;
      default:
        break;
    }
  }

  return {
    plan,
    payloads,
    rejected: intake.rejected.map((r) => ({
      rowIndex: r.rowIndex,
      object: r.object,
      reason: r.reason,
    })),
    sensitiveMapped: sensitiveMappedFields(stored),
  };
}
