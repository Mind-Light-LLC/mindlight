/**
 * Phil tool declarations: Platform (integrations, skills, standing monitors); not an area cell. One `PhilToolDecl` per tool; see `types.ts`.
 * No `any`, no em dashes.
 */

import { card, type PhilToolDecl } from './types.ts';

// prettier-ignore
export const PLATFORM_TOOLS: readonly PhilToolDecl[] = [
  { name: 'connect_integration', card: card('Connect Integration', 'connectors', 'settings:integrations', 'cta') },
  { name: 'skill_builder', card: card('Save Workspace Skill', 'settings', 'settings:skills', 'form') },
  { name: 'stage_monitor_commit', card: card('Stage Standing Monitor', 'phil', 'phil', 'form') },
  { name: 'retire_monitor_commit', card: card('Retire Standing Monitor', 'phil', 'phil', 'form') },
];
