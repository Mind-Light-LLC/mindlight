import { programWorkBuilder } from './schemas/programWorkBuilder';
import type { PhilWorkBuilderDefinition, PhilWorkBuilderObjectType } from './types';

const WORK_BUILDER_REGISTRY: Record<PhilWorkBuilderObjectType, PhilWorkBuilderDefinition | null> = {
  program: programWorkBuilder,
  event: null,
  campaign: null,
  marketing_campaign: null,
  document_entry: null,
  document_change: null,
  financial_analysis: null,
};

export function getPhilWorkBuilderDefinition(
  objectType: PhilWorkBuilderObjectType,
): PhilWorkBuilderDefinition | null {
  return WORK_BUILDER_REGISTRY[objectType] ?? null;
}
