/**
 * @module features/knowledge-hub
 *
 * Organizational Knowledge Hub: Body of Knowledge, Audit log, and Memories in
 * one multi-tab surface. Import only via this barrel (`@features/knowledge-hub`).
 */
export { KnowledgeHub, type KnowledgeHubProps } from './KnowledgeHub';
export { normalizeHubTab, type KnowledgeHubTabId } from './useKnowledgeHubController';
export type { TeamMember as KnowledgeHubTeamMember } from './types';
export { MemoryPageDoor, useMemoryCardGrid } from './grid/MemoryPageDoor';
export type { MemoryCardPageProps } from './grid/MemoryCardPage';
