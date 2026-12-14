import { api } from '../client';
import { createRecord, type ProgramSurfaceRecord } from './programSurfaceRecords';

export type Sb1383CategoryKey =
  | 'produce_lb'
  | 'dairy_lb'
  | 'protein_lb'
  | 'grains_lb'
  | 'prepared_lb'
  | 'non_food_lb'
  | 'other_lb';

export interface MealConnectPickupRow {
  readonly id: string;
  readonly externalId: string | null;
  readonly asOfDate: string;
  readonly category: string;
  readonly donorSite: string | null;
  readonly quantityLb: number;
  readonly unitOfMeasure: string;
  readonly totalValue: number;
  readonly sourceSystem: string;
  readonly updatedAt: string;
}

export interface MealConnectDonorSite {
  readonly id: string;
  readonly name: string;
  readonly city: string | null;
  readonly state: string | null;
  readonly updatedAt: string | null;
}

export interface MealConnectInventoryResult {
  readonly pickups: MealConnectPickupRow[];
  readonly donorSites: MealConnectDonorSite[];
  readonly donorSitesCount: number;
  readonly error: { message: string } | null;
}

export interface ProcessMealConnectPickupInput {
  readonly nonprofitId: string;
  readonly programId: string;
  readonly pickup: MealConnectPickupRow;
  readonly receivedLb: number;
  readonly sb1383Category: Sb1383CategoryKey;
  readonly notes?: string;
}

export interface ProcessMealConnectPickupResult {
  readonly stopRecord: ProgramSurfaceRecord | null;
  readonly pantryRecord: ProgramSurfaceRecord | null;
  readonly error: { message: string } | null;
}

const FOOD_INVENTORY_SOURCES: ReadonlySet<string> = new Set([
  'mealconnect',
  'primarius',
  'pantrysoft',
  'ceres',
  'food_rescue',
]);

const FOOD_CATEGORY_PATTERN =
  /food|produce|dairy|protein|meat|poultry|bakery|grain|bread|prepared|deli|grocery|pantry|meal|fruit|veg|rescue/i;

export function parseMealConnectDonorSite(
  valuationBasis: string | null | undefined,
): string | null {
  if (typeof valuationBasis !== 'string') return null;
  const match = /(?:^|\|)site:([^|]+)/.exec(valuationBasis);
  const site = match?.[1]?.trim() ?? '';
  return site.length > 0 ? site : null;
}

export function inferSb1383Category(rawCategory: string): Sb1383CategoryKey {
  const lower = rawCategory.trim().toLowerCase();
  if (/produce|fruit|veg|greens/.test(lower)) return 'produce_lb';
  if (/dairy|milk|cheese|yogurt|egg/.test(lower)) return 'dairy_lb';
  if (/protein|meat|poultry|seafood|fish|beef|pork|chicken/.test(lower)) return 'protein_lb';
  if (/grain|bakery|bread|pasta|rice|cereal|flour/.test(lower)) return 'grains_lb';
  if (/prepared|deli|meal|catering|ready/.test(lower)) return 'prepared_lb';
  if (/non[-_\s]?food|household|paper|hygiene/.test(lower)) return 'non_food_lb';
  return 'other_lb';
}

function normalizeUnitLabel(raw: string | null | undefined): string {
  const trimmed = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!trimmed || trimmed === 'pounds' || trimmed === 'pound' || trimmed === 'lbs') return 'lb';
  return trimmed;
}

function isFoodInventoryRow(row: {
  source_system: string | null;
  category: string;
  valuation_basis: string | null;
}): boolean {
  const src = (row.source_system ?? '').trim().toLowerCase();
  if (FOOD_INVENTORY_SOURCES.has(src)) return true;
  if (typeof row.valuation_basis === 'string' && /mealconnect/i.test(row.valuation_basis)) {
    return true;
  }
  return FOOD_CATEGORY_PATTERN.test(row.category);
}

/**
 * List synced MealConnect / food rescue pickups from `contributed_inventory` and
 * synced donor organization contacts from `crm_contacts` under org RLS.
 */
export async function listMealConnectInventory(
  nonprofitId: string,
): Promise<MealConnectInventoryResult> {
  if (typeof nonprofitId !== 'string' || !nonprofitId.trim()) {
    return { pickups: [], donorSites: [], donorSitesCount: 0, error: null };
  }

  const [invRes, orgRes] = await Promise.all([
    api.supabase
      .from('contributed_inventory')
      .select(
        'id, external_id, as_of_date, category, quantity, unit_of_measure, total_value, valuation_basis, source_system, updated_at, deleted_at',
      )
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('as_of_date', { ascending: false })
      .limit(50),
    api.supabase
      .from('crm_contacts')
      .select('id, org_name, address_city, address_state, updated_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('entity_type', 'organization')
      .limit(50),
  ]);

  if (invRes.error) {
    return {
      pickups: [],
      donorSites: [],
      donorSitesCount: 0,
      error: { message: invRes.error.message },
    };
  }

  const donorSites: MealConnectDonorSite[] = [];
  if (!orgRes.error && Array.isArray(orgRes.data)) {
    for (const row of orgRes.data) {
      const name = typeof row.org_name === 'string' ? row.org_name.trim() : '';
      if (!name) continue;
      donorSites.push({
        id: row.id,
        name,
        city: row.address_city ?? null,
        state: row.address_state ?? null,
        updatedAt: row.updated_at ?? null,
      });
    }
  }

  const rawRows = Array.isArray(invRes.data) ? invRes.data : [];
  const pickups: MealConnectPickupRow[] = rawRows.filter(isFoodInventoryRow).map((row) => ({
    id: row.id,
    externalId: row.external_id ?? null,
    asOfDate: row.as_of_date,
    category: row.category || 'Food Rescue',
    donorSite: parseMealConnectDonorSite(row.valuation_basis),
    quantityLb:
      typeof row.quantity === 'number' && Number.isFinite(row.quantity) ? row.quantity : 0,
    unitOfMeasure: normalizeUnitLabel(row.unit_of_measure),
    totalValue:
      typeof row.total_value === 'number' && Number.isFinite(row.total_value) ? row.total_value : 0,
    sourceSystem: (row.source_system ?? 'mealconnect').trim().toLowerCase() || 'mealconnect',
    updatedAt: row.updated_at,
  }));

  const distinctSiteNames = new Set<string>(donorSites.map((s) => s.name.toLowerCase()));
  for (const p of pickups) {
    if (p.donorSite) distinctSiteNames.add(p.donorSite.toLowerCase());
  }

  return {
    pickups,
    donorSites,
    donorSitesCount: distinctSiteNames.size,
    error: null,
  };
}

/**
 * Process a synced MealConnect pickup directly into the Food Recovery room:
 * 1. Logs a `field_sites` recovery stop with SB 1383 category weight so the
 *    7-category Scale Sheet totals update immediately on screen.
 * 2. Adds a confirmed inbound `inventory_catalog` item onto the Shared Pantry.
 */
export async function processMealConnectPickup(
  input: ProcessMealConnectPickupInput,
): Promise<ProcessMealConnectPickupResult> {
  const cleanLb =
    Number.isFinite(input.receivedLb) && input.receivedLb >= 0
      ? Math.round(input.receivedLb * 100) / 100
      : 0;
  if (!input.nonprofitId || !input.programId) {
    return {
      stopRecord: null,
      pantryRecord: null,
      error: { message: 'Organization and program are required to process a pickup.' },
    };
  }

  const zeroScale: Record<Sb1383CategoryKey, number> = {
    produce_lb: 0,
    dairy_lb: 0,
    protein_lb: 0,
    grains_lb: 0,
    prepared_lb: 0,
    non_food_lb: 0,
    other_lb: 0,
  };

  const stopRes = await createRecord({
    nonprofit_id: input.nonprofitId,
    program_id: input.programId,
    module_id: 'mealconnect_stops',
    module_type: 'field_sites',
    data: {
      kind: 'recovery_stop',
      site_name: input.pickup.donorSite || input.pickup.category || 'MealConnect Pickup',
      status: `Processed · ${cleanLb} lb`,
      mealconnect_inventory_id: input.pickup.id,
      mealconnect_external_id: input.pickup.externalId,
      ...zeroScale,
      [input.sb1383Category]: cleanLb,
      total_lb: cleanLb,
      category: input.pickup.category,
      as_of_date: input.pickup.asOfDate,
      notes: input.notes ?? '',
    },
  });

  if (stopRes.error) {
    return { stopRecord: null, pantryRecord: null, error: stopRes.error };
  }

  const itemLabel = `${input.pickup.category}${input.pickup.donorSite ? ` (${input.pickup.donorSite})` : ''}`;
  const pantryRes = await createRecord({
    nonprofit_id: input.nonprofitId,
    program_id: input.programId,
    module_id: 'mealconnect_pantry',
    module_type: 'inventory_catalog',
    data: {
      item_name: itemLabel,
      name: itemLabel,
      quantity: cleanLb,
      unit: input.pickup.unitOfMeasure || 'lb',
      direction: 'inbound',
      category: input.sb1383Category.replace(/_lb$/, ''),
      recorded_at: new Date().toISOString(),
      confirmed: true,
      needs_confirmation: false,
      waste: false,
      source: 'mealconnect',
      mealconnect_inventory_id: input.pickup.id,
    },
  });

  if (pantryRes.error) {
    return { stopRecord: stopRes.data, pantryRecord: null, error: pantryRes.error };
  }

  return {
    stopRecord: stopRes.data,
    pantryRecord: pantryRes.data,
    error: null,
  };
}
