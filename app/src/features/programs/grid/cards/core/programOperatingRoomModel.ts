import type { ProgramFieldChannel, ProgramSurfaceRecord } from '@api';
import {
  computeInventoryTotals,
  parseInventoryItem,
  type InventoryItemData,
} from '@features/program-surfaces';
import { resolveProgramStaffing } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';

export type ProgramRoomKind = 'distribution' | 'recovery' | 'mobile' | 'education';

export interface PersonPill {
  readonly id: string;
  readonly initials: string;
  readonly name: string;
  readonly role: 'Staff' | 'Volunteer';
}

export interface RoomHeadlineSpec {
  readonly kind: ProgramRoomKind;
  readonly eyebrow: string;
  readonly title: string;
  readonly subtitle: string;
  readonly usesSharedPantry: boolean;
}

export interface ScaleSheetTotals {
  readonly totalLb: number;
  readonly produceLb: number;
  readonly dairyLb: number;
  readonly proteinLb: number;
  readonly grainsLb: number;
  readonly preparedLb: number;
  readonly nonFoodLb: number;
  readonly otherLb: number;
  readonly recordedAt: string | null;
}

export function inferProgramRoomKind(name: string): ProgramRoomKind {
  const lower = name.trim().toLowerCase();
  if (lower.includes('education') || lower.includes('school') || lower.includes('class')) {
    return 'education';
  }
  if (lower.includes('mobile') || lower.includes('truck')) {
    return 'mobile';
  }
  if (lower.includes('recovery') || lower.includes('rescue') || lower.includes('pickup')) {
    return 'recovery';
  }
  return 'distribution';
}

export function getRoomHeadline(
  kind: ProgramRoomKind,
  programName: string,
  leadName: string | null,
): RoomHeadlineSpec {
  const lead = leadName ? `Led by ${leadName}. ` : '';
  switch (kind) {
    case 'recovery':
      return {
        kind,
        eyebrow: `Programs · ${programName}`,
        title: "Today's pickups",
        subtitle: `${lead}Pounds land on the shared pantry. A bad load stays off it.`,
        usesSharedPantry: true,
      };
    case 'mobile':
      return {
        kind,
        eyebrow: `Programs · ${programName}`,
        title: 'This run',
        subtitle: `${lead}What left the warehouse and what came back, on the shared pantry.`,
        usesSharedPantry: true,
      };
    case 'education':
      return {
        kind,
        eyebrow: `Programs · ${programName}`,
        title: "Today's session",
        subtitle: `${lead}A session log and a small kit. This program does not hold pantry stock.`,
        usesSharedPantry: false,
      };
    case 'distribution':
    default:
      return {
        kind,
        eyebrow: `Programs · ${programName}`,
        title: "Today's floor",
        subtitle: `${lead}Same pantry as Recovery and Mobile Pantry.`,
        usesSharedPantry: true,
      };
  }
}

export function normalizeDigitsPhone(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\D/g, '').slice(-10);
}

export function buildSenderResolver(
  channels: readonly ProgramFieldChannel[],
  roster: ProgramsPageData['roster'],
): (phone: string) => { name: string; role: string } | null {
  const byPhone = new Map<string, { name: string; role: string }>();
  for (const ch of channels) {
    const key = normalizeDigitsPhone(ch.phone_e164);
    if (!key) continue;
    const isVol = ch.worker_role.toLowerCase().includes('volunteer');
    byPhone.set(key, {
      name: ch.worker_name || ch.phone_e164,
      role: isVol ? 'Volunteer' : 'Staff',
    });
  }
  for (const member of roster) {
    const rawPhone = (member as { phone?: string | null }).phone;
    const key = normalizeDigitsPhone(rawPhone);
    if (!key || byPhone.has(key)) continue;
    const isVol = (member.role ?? '').toLowerCase().includes('volunteer');
    const fullName =
      member.profiles?.full_name?.trim() || member.job_title?.trim() || 'Team member';
    byPhone.set(key, {
      name: fullName,
      role: isVol ? 'Volunteer' : 'Staff',
    });
  }
  return (phone: string) => {
    const key = normalizeDigitsPhone(phone);
    return key ? (byPhone.get(key) ?? null) : null;
  };
}

export function buildShiftPeople(
  program: ProgramsPageProgram,
  data: ProgramsPageData,
  channels: readonly ProgramFieldChannel[],
): PersonPill[] {
  const pills: PersonPill[] = [];
  const seen = new Set<string>();
  const add = (id: string, name: string, role: 'Staff' | 'Volunteer') => {
    const clean = name.trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    const parts = clean.split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
        : clean.slice(0, 2).toUpperCase();
    pills.push({ id, initials, name: clean, role });
  };

  const staffing = resolveProgramStaffing(program, data.roster);
  if (staffing.lead) add(`lead-${staffing.lead.id}`, staffing.lead.name, 'Staff');
  for (const member of staffing.members) {
    const isVol = member.title.toLowerCase().includes('volunteer');
    add(`member-${member.id}`, member.name, isVol ? 'Volunteer' : 'Staff');
  }
  for (const ch of channels) {
    if (ch.program_id !== program.id || !ch.active) continue;
    const role = ch.worker_role.toLowerCase().includes('volunteer') ? 'Volunteer' : 'Staff';
    add(`ch-${ch.id}`, ch.worker_name, role);
  }
  return pills;
}

export function computeSharedPantryStats(records: readonly ProgramSurfaceRecord[]): {
  readonly items: Array<{ record: ProgramSurfaceRecord; item: InventoryItemData }>;
  readonly wasteItems: Array<{ record: ProgramSurfaceRecord; item: InventoryItemData }>;
  readonly totalOnHand: number;
  readonly totalWaste: number;
  readonly lowStock: Array<{ name: string; quantity: number; unit: string }>;
} {
  const items: Array<{ record: ProgramSurfaceRecord; item: InventoryItemData }> = [];
  const wasteItems: Array<{ record: ProgramSurfaceRecord; item: InventoryItemData }> = [];

  for (const record of records) {
    const item = parseInventoryItem(record.data);
    if (item.waste) wasteItems.push({ record, item });
    else items.push({ record, item });
  }

  const totals = computeInventoryTotals(items.map((x) => x.item));
  const byName = new Map<string, { quantity: number; unit: string }>();
  for (const { item } of items) {
    const key = item.name.trim().toLowerCase();
    if (!key) continue;
    const prev = byName.get(key) ?? { quantity: 0, unit: item.unit || 'units' };
    const delta = item.direction === 'outbound' ? -item.quantity : item.quantity;
    byName.set(key, { quantity: prev.quantity + delta, unit: prev.unit || item.unit || 'units' });
  }

  const lowStock = Array.from(byName.entries())
    .filter(([, v]) => v.quantity > 0 && v.quantity <= 5)
    .map(([name, v]) => ({
      name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
      quantity: v.quantity,
      unit: v.unit,
    }));

  const totalWaste = wasteItems.reduce((sum, x) => sum + x.item.quantity, 0);

  return {
    items,
    wasteItems,
    totalOnHand: Math.max(0, totals.onHand),
    totalWaste,
    lowStock,
  };
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function readScaleSheetTotals(records: readonly ProgramSurfaceRecord[]): ScaleSheetTotals {
  const scaleRecords = records.filter(
    (r) =>
      r.module_type === 'scale_sheet' ||
      r.data.kind === 'scale_sheet' ||
      typeof r.data.produce_lb === 'number',
  );
  let produceLb = 0;
  let dairyLb = 0;
  let proteinLb = 0;
  let grainsLb = 0;
  let preparedLb = 0;
  let nonFoodLb = 0;
  let otherLb = 0;
  let recordedAt: string | null = null;

  for (const r of scaleRecords) {
    produceLb += num(r.data.produce_lb);
    dairyLb += num(r.data.dairy_lb);
    proteinLb += num(r.data.protein_lb);
    grainsLb += num(r.data.grains_lb);
    preparedLb += num(r.data.prepared_lb);
    nonFoodLb += num(r.data.non_food_lb);
    otherLb += num(r.data.other_lb);
    if (!recordedAt) recordedAt = r.created_at ?? null;
  }

  const totalLb = produceLb + dairyLb + proteinLb + grainsLb + preparedLb + nonFoodLb + otherLb;
  return {
    totalLb,
    produceLb,
    dairyLb,
    proteinLb,
    grainsLb,
    preparedLb,
    nonFoodLb,
    otherLb,
    recordedAt,
  };
}
