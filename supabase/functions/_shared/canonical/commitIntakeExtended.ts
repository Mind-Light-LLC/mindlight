/**
 * Extended canonical commit mappers for the remaining Nonprofit Canonical Model
 * objects (`organization`, `pledge`, `recurring_gift`, `registration`,
 * `auction_lot`, `inventory_flow`, `engagement`, `note`).
 *
 * Pure mapping layer: keeps mapped canonical values, source, and file-level
 * `unmapped_columns` names (never unmapped cell values).
 * No `any`. No em dashes.
 */
import type { CanonicalRecord } from './mod.ts';

function storedRaw(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  return { canonical: record.values, unmapped_columns: unmappedColumns, source: record.source };
}

function optStr(value: unknown): string | null {
  return value !== undefined && value !== null && String(value).trim()
    ? String(value).trim()
    : null;
}

function optNum(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function organizationToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    name: optStr(v.name) ?? 'Unnamed Organization',
    ein: optStr(v.ein),
    kind: optStr(v.kind) ?? 'other',
    email: optStr(v.email),
    address_city: optStr(v.address_city),
    address_state: optStr(v.address_state),
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: optStr(v.updated_at ?? v.created_at),
  };
}

export function pledgeToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    amount: optNum(v.amount) ?? 0,
    pledged_at: optStr(v.pledged_at),
    person_external_id: optStr(v.person_id),
    organization_external_id: optStr(v.organization_id),
    campaign_external_id: optStr(v.campaign_id),
    amount_fulfilled: optNum(v.amount_fulfilled) ?? 0,
    due_at: optStr(v.due_at),
    schedule: optStr(v.schedule),
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: optStr(v.updated_at ?? v.pledged_at),
  };
}

export function recurringGiftToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    person_external_id: optStr(v.person_id),
    amount: optNum(v.amount) ?? 0,
    frequency: optStr(v.frequency) ?? 'monthly',
    status: optStr(v.status) ?? 'active',
    started_at: optStr(v.started_at),
    ended_at: optStr(v.ended_at),
    currency: optStr(v.currency) ?? 'usd',
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: optStr(v.updated_at ?? v.started_at),
  };
}

export function registrationToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    event_external_id: optStr(v.event_id) ?? 'unknown_event',
    person_external_id: optStr(v.person_id),
    ticket_type: optStr(v.ticket_type),
    quantity: optNum(v.quantity) ?? 1,
    amount_paid: optNum(v.amount_paid) ?? 0,
    status: optStr(v.status) ?? 'registered',
    checked_in_at: optStr(v.checked_in_at),
    raw_data: storedRaw(record, unmappedColumns),
    source_updated_at: optStr(v.updated_at ?? v.checked_in_at),
  };
}

export function auctionLotToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    title: optStr(v.title) ?? 'Untitled Auction Lot',
    event_external_id: optStr(v.event_id),
    lot_number: optStr(v.lot_number),
    fair_market_value: optNum(v.fair_market_value) ?? 0,
    starting_bid: optNum(v.starting_bid) ?? 0,
    final_bid: optNum(v.final_bid) ?? 0,
    bid_count: Math.max(0, Math.trunc(optNum(v.bid_count) ?? 0)),
    donated_by_person_external_id: optStr(v.donated_by_person_id),
    winner_person_external_id: optStr(v.winner_person_id),
    status: optStr(v.status) ?? 'draft',
    raw_data: storedRaw(record, unmappedColumns),
  };
}

export function inventoryFlowToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    direction: optStr(v.direction) ?? 'received',
    occurred_at: optStr(v.occurred_at),
    quantity: optNum(v.quantity) ?? 0,
    unit: optStr(v.unit) ?? 'units',
    category: optStr(v.category) ?? 'general',
    counterparty_name: optStr(v.counterparty_name),
    organization_external_id: optStr(v.organization_id),
    estimated_value: optNum(v.estimated_value) ?? 0,
    location: optStr(v.location),
    program_name: optStr(v.program_name),
    raw_data: storedRaw(record, unmappedColumns),
  };
}

export function engagementToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    person_external_id: optStr(v.person_id),
    occurred_at: optStr(v.occurred_at),
    channel: optStr(v.channel) ?? 'email',
    direction: optStr(v.direction) ?? 'outbound',
    subject: optStr(v.subject),
    campaign_external_id: optStr(v.campaign_id),
    opened: typeof v.opened === 'boolean' ? v.opened : null,
    clicked: typeof v.clicked === 'boolean' ? v.clicked : null,
    raw_data: storedRaw(record, unmappedColumns),
  };
}

export function noteToRow(record: CanonicalRecord, unmappedColumns: readonly string[]) {
  const v = record.values;
  return {
    external_id: String(record.external_id),
    body: optStr(v.body) ?? '',
    written_at: optStr(v.written_at),
    person_external_id: optStr(v.person_id),
    author_name: optStr(v.author_name),
    raw_data: storedRaw(record, unmappedColumns),
  };
}
