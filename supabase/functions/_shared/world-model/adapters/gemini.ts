/**
 * Gemini adapter — converts capabilities to Gemini function declarations.
 *
 * Near-identity to the existing buildGeminiFunctionDeclarations in
 * phil-v2/tools/index.ts: inputSchema is the same JSON-Schema shape
 * Gemini consumes directly.
 *
 * SCOPE NOTE: Phil v2's existing ToolScope is private | public (data-domain tag).
 * The world model's CapabilityScope is public | workspace | staff (access band).
 * Migration maps private -> workspace.
 *
 * DEPENDENCY DIRECTION: The registry NEVER imports an adapter.
 * Adapters IMPORT the registry.
 */

import type { Capability } from '../registry/mod.ts';

/**
 * Gemini function declaration shape.
 * Matches the GenerativeAI SDK's FunctionDeclaration type.
 */
export type GeminiFunctionDeclaration = {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
};

/**
 * Convert capabilities to Gemini function declarations.
 *
 * Each capability's input schema maps directly to Gemini's parameter object.
 * Properties are passed through since ParameterDef is already JSON-Schema-ish
 * (type, description, minimum, maximum, items, enum).
 */
export function toGeminiFunctionDeclarations(
  capabilities: readonly Capability[],
): GeminiFunctionDeclaration[] {
  return capabilities.map((cap) => ({
    name: cap.name,
    description: cap.description,
    parameters: {
      type: 'object' as const,
      properties: cap.input.properties,
      ...(cap.input.required && cap.input.required.length > 0
        ? { required: cap.input.required }
        : {}),
    },
  }));
}
