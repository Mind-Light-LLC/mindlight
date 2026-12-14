/**
 * Ontology-backed record access and tool surface projection tests (Deno).
 *
 * Verifies that:
 * 1. RECORD_KIND_ONTOLOGY is the single source for domains, tables, skills,
 *    specialist tools, capability overrides, and trail event prefixes across
 *    finance, donors, and volunteers.
 * 2. kindForTableName resolves gated tables to their RecordKind and returns
 *    null for open tables.
 * 3. SURFACE_TOOL_GROUPS and resolveSurfaceLabel project TOOL_SURFACE_MAP
 *    and surfaceForTool across all workspace surfaces and connector reads.
 *
 * Pure. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  kindForCapability,
  kindForSkill,
  kindForTableName,
  kindForToolName,
  kindForTrailEvent,
  RECORD_KIND_ONTOLOGY,
  type RecordKind,
  SKILL_RECORD_KIND,
} from './recordKinds.ts';
import {
  resolveSurfaceLabel,
  SURFACE_TOOL_GROUPS,
  surfaceForTool,
  TOOL_SURFACE_MAP,
} from '../toolSurfaceMap.ts';
import { WORKSPACE_ATLAS } from '../workspaceAtlas.ts';
import { getSurface } from '../../platform/surfaceRegistry.ts';
import { CONNECTOR_READ_CAPABILITY_NAMES } from '../../world-model/registry/connectorReadCapabilities.ts';

const RECORD_KINDS: readonly RecordKind[] = ['finance', 'donors', 'volunteers'];

Deno.test(
  'RECORD_KIND_ONTOLOGY derives skills, capabilities, specialist tools, and trail prefixes',
  () => {
    for (const kind of RECORD_KINDS) {
      const entry = RECORD_KIND_ONTOLOGY[kind];
      assert(entry, `missing ontology entry for ${kind}`);

      for (const domain of entry.domains) {
        assertEquals(kindForCapability({ name: `synthetic_${domain}_cap`, domain }), kind);
      }

      for (const skill of entry.skills) {
        assertEquals(SKILL_RECORD_KIND[skill], kind);
        assertEquals(kindForSkill(skill), kind);
        assertEquals(kindForToolName(skill), kind);
      }

      for (const tool of entry.specialistTools) {
        assertEquals(kindForToolName(tool), kind);
      }

      for (const capName of entry.capabilityNames) {
        assertEquals(kindForCapability({ name: capName, domain: 'team' }), kind);
        assertEquals(kindForToolName(capName), kind);
      }

      for (const prefix of entry.trailPrefixes) {
        assertEquals(kindForTrailEvent(`${prefix}.created`), kind);
        assertEquals(kindForTrailEvent(`${prefix}.updated`), kind);
      }
    }

    assertEquals(kindForCapability({ name: 'get_integration_status', domain: 'finance' }), null);
    assertEquals(kindForSkill('unknown_skill'), null);
    assertEquals(kindForTrailEvent('program.updated'), null);
  },
);

Deno.test('kindForTableName resolves gated tables and returns null for open tables', () => {
  const expectedByKind: Readonly<Record<RecordKind, readonly string[]>> = {
    finance: [
      'financial_transactions',
      'nonprofit_funds',
      'budgets',
      'payroll_allocations',
      'vendor_invoices',
    ],
    donors: ['donations', 'crm_contacts', 'pledges'],
    volunteers: ['volunteer_people', 'volunteer_shifts'],
  };

  for (const kind of RECORD_KINDS) {
    for (const table of expectedByKind[kind]) {
      assertEquals(kindForTableName(table), kind, `expected ${table} -> ${kind}`);
      assertEquals(kindForTableName(`  ${table.toUpperCase()}  `), kind);
    }
  }

  for (const openTable of [
    'nonprofit_programs',
    'nonprofit_grant_applications',
    '',
    'constructor',
  ]) {
    assertEquals(kindForTableName(openTable), null, `expected ${openTable} -> null`);
  }
});

Deno.test(
  'SURFACE_TOOL_GROUPS and resolveSurfaceLabel project TOOL_SURFACE_MAP and surfaceForTool',
  () => {
    assertEquals(resolveSurfaceLabel('donors', 'Fallback'), WORKSPACE_ATLAS.donors.label);
    assertEquals(resolveSurfaceLabel('financials', 'Fallback'), WORKSPACE_ATLAS.financials.label);
    assertEquals(
      resolveSurfaceLabel('campaigns', 'Campaigns'),
      getSurface('campaigns')?.label ?? 'Campaigns',
    );
    assertEquals(resolveSurfaceLabel('nonexistent-surface', 'Fallback Label'), 'Fallback Label');

    for (const [surfaceId, group] of Object.entries(SURFACE_TOOL_GROUPS)) {
      const label = resolveSurfaceLabel(surfaceId, group.fallbackLabel);
      for (const toolName of group.tools) {
        assertEquals(TOOL_SURFACE_MAP[toolName], label, `${toolName} should map to ${label}`);
        assertEquals(surfaceForTool(toolName), label);
      }
    }

    const donorsLabel = resolveSurfaceLabel('donors', SURFACE_TOOL_GROUPS.donors.fallbackLabel);
    for (const connectorCap of CONNECTOR_READ_CAPABILITY_NAMES) {
      assertEquals(TOOL_SURFACE_MAP[connectorCap], donorsLabel);
      assertEquals(surfaceForTool(connectorCap), donorsLabel);
    }
  },
);
