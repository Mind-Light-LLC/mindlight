import type { PhilWorkBuilderDefinition, PhilWorkBuilderField } from '../types';

export function getWorkBuilderFields(
  definition: PhilWorkBuilderDefinition,
): PhilWorkBuilderField[] {
  return definition.sections.flatMap((section) => section.fields);
}

export function getInitialWorkBuilderValues(
  definition: PhilWorkBuilderDefinition,
  seedValues: Record<string, unknown> = {},
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of getWorkBuilderFields(definition)) {
    const seeded = seedValues[field.id];
    values[field.id] =
      typeof seeded === 'string' || typeof seeded === 'number' ? String(seeded) : '';
  }
  return values;
}

export function getMissingRequiredFieldIds(
  definition: PhilWorkBuilderDefinition,
  values: Record<string, string>,
): string[] {
  return getWorkBuilderFields(definition)
    .filter((field) => field.required && !String(values[field.id] || '').trim())
    .map((field) => field.id);
}

export function getSectionMissingCount(
  fields: PhilWorkBuilderField[],
  missingRequiredFieldIds: string[],
): number {
  const missing = new Set(missingRequiredFieldIds);
  return fields.filter((field) => missing.has(field.id)).length;
}
