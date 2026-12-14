/**
 * MCP adapter: converts capabilities to Model Context Protocol tool definitions.
 *
 * This is the seam that lets an EXTERNAL agent (Claude Code, Codex, Cursor, a
 * customer's own assistant) call the same verbs Phil calls, from the same
 * declaration, under the same scope bands. The registry is the single source of
 * truth for what Mind Light can do; this file only re-expresses it in MCP's
 * shape. It adds no capability and removes none.
 *
 * DEPENDENCY DIRECTION: The registry NEVER imports an adapter.
 * Adapters IMPORT the registry.
 *
 * WHY THIS FAILS LOUDLY RATHER THAN SKIPPING. An MCP client discovers what it is
 * allowed to do exclusively from `tools/list`. A capability silently dropped
 * here is not a degraded tool, it is a capability that no external caller can
 * ever learn exists, and nothing downstream would report it: the server would
 * answer a well-formed list that is quietly short. So every reason a capability
 * cannot be expressed throws `McpAdapterError` naming the capability and the
 * reason, and the caller gets a red boot instead of a lie.
 *
 * SCOPE IS NOT ENFORCED HERE. This function converts whatever it is handed.
 * Filtering by the caller's band is `filterByScope`'s job and belongs to the
 * transport, which is the only layer that knows who is asking. Passing the whole
 * catalog to an anonymous caller would be a transport bug, not an adapter bug,
 * and putting a scope check here would hide it by making the adapter look like a
 * second gate when it is not one.
 *
 * No `any`. No em dashes.
 */

import type { Capability, CapabilityOutputSchema } from '../registry/mod.ts';

/**
 * MCP tool definition shape.
 *
 * `outputSchema` carries `properties` derived from the capability's declared
 * output fields. The Phase 1 stub of this type described output as only
 * `{ type, description }`, which is a schema that permits any object and
 * therefore tells a client nothing it could validate against. Capabilities
 * already declare their fields, so the information exists and is passed through.
 */
export type McpToolDefinition = {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  outputSchema?: {
    type: 'object';
    description: string;
    properties?: Record<string, unknown>;
  };
};

/** Thrown when a capability cannot be honestly expressed as an MCP tool. */
export class McpAdapterError extends Error {
  readonly capabilityName: string;
  readonly reason: string;

  constructor(capabilityName: string, reason: string) {
    super(`Capability '${capabilityName}' cannot be exposed as an MCP tool: ${reason}`);
    this.name = 'McpAdapterError';
    this.capabilityName = capabilityName;
    this.reason = reason;
  }
}

/**
 * Tool names an MCP client will accept. Capability names are already
 * snake_case, so this is a guard against a future entry rather than a
 * transformation: renaming a capability to fit would silently break every
 * caller that learned the old name from a previous `tools/list`.
 */
const MCP_TOOL_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

/** Non-empty after trimming. */
function isFilled(value: string): boolean {
  return value.trim().length > 0;
}

/**
 * Convert a capability's declared output into an MCP output schema.
 *
 * `fields` is optional on `CapabilityOutputSchema`. When absent, the schema is
 * emitted with its description and no `properties`, which is an honest "an
 * object, shape undeclared" rather than an invented one. When present, each
 * field becomes a JSON Schema property carrying its type and description.
 */
function toOutputSchema(output: CapabilityOutputSchema): McpToolDefinition['outputSchema'] {
  const fields = output.fields;
  if (!fields || Object.keys(fields).length === 0) {
    return { type: 'object', description: output.description };
  }

  const properties: Record<string, unknown> = {};
  for (const [fieldName, field] of Object.entries(fields)) {
    properties[fieldName] = field.description
      ? { type: field.type, description: field.description }
      : { type: field.type };
  }

  return { type: 'object', description: output.description, properties };
}

/**
 * Validate one capability, or throw naming it.
 *
 * The checks are the properties an MCP client depends on and TypeScript cannot
 * guarantee, because the catalog is data: a required string can be present and
 * empty, and a description is what the calling model reads to decide whether the
 * tool is the right one. An empty description produces a tool that is listed and
 * never correctly chosen, which is worse than a boot failure because it looks
 * like a model quality problem.
 */
function assertExpressible(cap: Capability): void {
  if (!isFilled(cap.name)) {
    throw new McpAdapterError('(unnamed)', 'name is empty');
  }
  if (!MCP_TOOL_NAME_PATTERN.test(cap.name)) {
    throw new McpAdapterError(
      cap.name,
      'name must be 1 to 128 characters of [a-zA-Z0-9_-] to be a valid MCP tool name',
    );
  }
  if (!isFilled(cap.description)) {
    throw new McpAdapterError(cap.name, 'description is empty, so no client could choose it');
  }
  if (cap.input.type !== 'object') {
    throw new McpAdapterError(
      cap.name,
      `input schema type must be 'object', got '${cap.input.type}'`,
    );
  }
  if (!isFilled(cap.output.description)) {
    throw new McpAdapterError(cap.name, 'output schema description is empty');
  }
}

/**
 * Convert capabilities to MCP tool definitions, in the order given.
 *
 * Throws `McpAdapterError` on the first capability that cannot be expressed, and
 * on a duplicate name. Duplicates matter more here than anywhere else the
 * catalog is consumed: MCP addresses tools by name, so two entries sharing one
 * would make which handler runs depend on client-side map insertion order. The
 * catalog is assembled from a dozen files, so this is a real collision risk and
 * not a theoretical one.
 */
export function toMcpToolDefinitions(capabilities: readonly Capability[]): McpToolDefinition[] {
  const seen = new Set<string>();
  const tools: McpToolDefinition[] = [];

  for (const cap of capabilities) {
    assertExpressible(cap);

    if (seen.has(cap.name)) {
      throw new McpAdapterError(cap.name, 'duplicate tool name in the supplied capability list');
    }
    seen.add(cap.name);

    const required = cap.input.required;
    tools.push({
      name: cap.name,
      description: cap.description,
      inputSchema: {
        type: 'object',
        properties: cap.input.properties,
        ...(required && required.length > 0 ? { required } : {}),
      },
      outputSchema: toOutputSchema(cap.output),
    });
  }

  return tools;
}
