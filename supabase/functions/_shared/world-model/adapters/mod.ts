/**
 * Adapter barrel — interface stubs for Phase 2 consumers.
 */

export type { GeminiFunctionDeclaration } from './gemini.ts';
export { toGeminiFunctionDeclarations } from './gemini.ts';

export type { McpToolDefinition } from './mcp.ts';
export { toMcpToolDefinitions } from './mcp.ts';

export type { WorldModelClient } from './frontendContract.ts';
export { createWorldModelClient } from './frontendContract.ts';
