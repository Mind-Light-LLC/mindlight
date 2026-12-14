import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';

export type InventoryDirection = 'inbound' | 'outbound';

export type InventoryItemData = {
  name: string;
  quantity: number;
  unit: string;
  direction: InventoryDirection;
  mediaUrl: string | null;
  phone: string | null;
  recordedAt: string | null;
  confidence: number | null;
  confirmed: boolean;
  waste: boolean;
  source: string | null;
};

export type InventoryConfig = {
  directions: InventoryDirection[];
  unitLabel: string;
};

const DEFAULT_DIRECTIONS: InventoryDirection[] = ['inbound', 'outbound'];

function isDirection(value: unknown): value is InventoryDirection {
  return value === 'inbound' || value === 'outbound';
}

function cleanStr(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Read the module config (directions + unit label) with safe fallbacks. */
export function parseInventoryConfig(module: ProgramSurfaceModuleV1): InventoryConfig {
  const rawDirections = module.config.directions;
  const directions = Array.isArray(rawDirections) ? rawDirections.filter(isDirection) : [];
  const unitLabelRaw = module.config.unitLabel;
  const unitLabel =
    typeof unitLabelRaw === 'string' && unitLabelRaw.trim() ? unitLabelRaw.trim() : 'items';
  return {
    directions: directions.length ? directions : DEFAULT_DIRECTIONS,
    unitLabel,
  };
}

/** Normalize a stored record payload into a typed inventory item, preserving photo and sender metadata. */
export function parseInventoryItem(data: Record<string, unknown>): InventoryItemData {
  const quantityRaw = typeof data.quantity === 'number' ? data.quantity : Number(data.quantity);
  const confidenceRaw =
    typeof data.confidence === 'number' ? data.confidence : Number(data.confidence);
  const confidence = Number.isFinite(confidenceRaw) ? confidenceRaw : null;
  const needsConfirmation =
    data.needs_confirmation === true || (confidence !== null && confidence < 0.75);
  return {
    name: typeof data.name === 'string' ? data.name : '',
    quantity: Number.isFinite(quantityRaw) ? quantityRaw : 0,
    unit: typeof data.unit === 'string' ? data.unit : '',
    direction: isDirection(data.direction) ? data.direction : 'inbound',
    mediaUrl: cleanStr(data.media_url) ?? cleanStr(data.image_url),
    phone: cleanStr(data.phone) ?? cleanStr(data.sender_phone),
    recordedAt: cleanStr(data.recorded_at),
    confidence,
    confirmed: data.confirmed === true || !needsConfirmation,
    waste: data.waste === true,
    source: cleanStr(data.source),
  };
}

export type InventoryTotals = {
  inbound: number;
  outbound: number;
  onHand: number;
};

/** Sum inbound and outbound quantities and the net on-hand across non-waste items. */
export function computeInventoryTotals(items: InventoryItemData[]): InventoryTotals {
  let inbound = 0;
  let outbound = 0;
  for (const item of items) {
    if (item.waste) continue;
    if (item.direction === 'outbound') outbound += item.quantity;
    else inbound += item.quantity;
  }
  return { inbound, outbound, onHand: inbound - outbound };
}

export function directionLabel(direction: InventoryDirection): string {
  return direction === 'outbound' ? 'Out' : 'In';
}
