/**
 * Input validation for capability invocation.
 * Lifted from phil-v2/tools/validateArgs.ts pattern:
 *   { ok: true, args } | { ok: false, error }
 *
 * Validates required fields and basic type matching against the
 * capability's input schema. Intentionally lightweight — not a full
 * JSON Schema validator.
 *
 * Does NOT enforce minimum/maximum: schema bounds are hints to the model,
 * and handlers clamp ranges themselves via `clampLimit`. This matches
 * Phil v2's established convention (validateArgs.ts line 13).
 */

import type { CapabilityInputSchema, ParameterDef } from './types.ts';

export type ValidateInputResult =
  { ok: true; args: Record<string, unknown> } | { ok: false; error: string };

/**
 * Validate args against a CapabilityInputSchema.
 * Checks required fields exist and basic type matching.
 */
export function validateInput(
  args: Record<string, unknown>,
  schema: CapabilityInputSchema,
): ValidateInputResult {
  const errors: string[] = [];

  // Check required fields
  if (schema.required) {
    for (const field of schema.required) {
      if (args[field] === undefined || args[field] === null) {
        errors.push(`Missing required field: ${field}`);
      }
    }
  }

  // Type-check provided fields
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null) continue;
    const paramDef = schema.properties[key];
    if (!paramDef) continue; // Extra fields are allowed (pass-through)

    if (!typeMatches(value, paramDef)) {
      errors.push(`Field "${key}" must be ${paramDef.type}, got ${typeof value}`);
    }

    // Range bounds (minimum/maximum) are NOT enforced here — they are
    // hints to the model. Handlers clamp via clampLimit().

    // Enum checks
    if (paramDef.enum && typeof value === 'string') {
      if (!paramDef.enum.includes(value)) {
        errors.push(`Field "${key}" must be one of: ${paramDef.enum.join(', ')}`);
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors.join('; ') };
  }

  return { ok: true, args };
}

function typeMatches(value: unknown, def: ParameterDef): boolean {
  switch (def.type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
    case 'integer':
      return typeof value === 'number';
    case 'boolean':
      return typeof value === 'boolean';
    case 'object':
      return typeof value === 'object' && !Array.isArray(value);
    case 'array':
      return Array.isArray(value);
    default:
      return true;
  }
}
