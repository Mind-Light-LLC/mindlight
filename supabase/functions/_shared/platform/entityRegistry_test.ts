/**
 * Platform entity registry tests (Deno).
 *
 * Verifies the canonical entity ontology across World Model EntityClass,
 * Product Contract objects, NCM v1 canonical objects, Phil v3 citation kinds,
 * record-access kinds, and tool-to-surface provenance labels.
 *
 * Pure tests. No I/O, no `any`, no em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import type { EntityClass } from '../world-model/domain/snapshot.ts';
import { CANONICAL_OBJECTS } from '../canonical/objects.ts';
import { PHIL_V3_CITATION_KINDS } from '../philV3/citation.ts';
import {
  kindForCapability,
  kindForSkill,
  kindForToolName,
  kindForTrailEvent,
  SKILL_RECORD_KIND,
} from '../philV3/access/recordKinds.ts';
import { TOOL_SURFACE_MAP } from '../philV3/toolSurfaceMap.ts';
import { PRODUCT_OBJECT_IDS } from './entityTypes.ts';
import {
  getEntity,
  getEntityByCitationKind,
  getEntityByTable,
  listEntitiesByProductObject,
  PLATFORM_ENTITIES,
} from './entityRegistry.ts';
import {
  buildCapabilityRecordKindOverrides,
  buildDomainRecordKindProjection,
  buildSkillRecordKindProjection,
  buildToolRecordKindProjection,
  buildToolSurfaceProjection,
  buildTrailPrefixProjection,
  resolveEntitySurfaceLabel,
} from './entityProjections.ts';

const ALL_ENTITY_CLASSES: readonly EntityClass[] = [
  'organization',
  'programs',
  'grants',
  'grant_applications',
  'opportunities',
  'funders',
  'campaigns',
  'events',
  'donations',
  'team',
  'financial_transactions',
  'assertions',
];

Deno.test('PLATFORM_ENTITIES has unique ids and covers all 12 EntityClass values', () => {
  const ids = PLATFORM_ENTITIES.map((entity) => entity.id);
  const uniqueIds = new Set(ids);
  assertEquals(ids.length, uniqueIds.size, 'duplicate entity ids found');
  assertEquals([...ids].sort(), [...ALL_ENTITY_CLASSES].sort());
});

Deno.test(
  'every entity links to a valid ProductObjectId and lookup helpers resolve cleanly',
  () => {
    const validObjects = new Set(PRODUCT_OBJECT_IDS);
    for (const entity of PLATFORM_ENTITIES) {
      assert(validObjects.has(entity.productObject), `invalid productObject on ${entity.id}`);
      assertEquals(getEntity(entity.id), entity);
      assertEquals(getEntityByTable(entity.table), entity);
      const byProduct = listEntitiesByProductObject(entity.productObject);
      assert(byProduct.some((candidate) => candidate.id === entity.id));
    }
    assertEquals(getEntityByTable('no_such_table'), null);
  },
);

Deno.test('every CanonicalObjectName in CANONICAL_OBJECTS is mapped by at least one entity', () => {
  const mappedNcm = new Set(PLATFORM_ENTITIES.flatMap((entity) => entity.ncmObjects));
  for (const obj of CANONICAL_OBJECTS) {
    assert(
      mappedNcm.has(obj.name),
      `CanonicalObjectName "${obj.name}" is not mapped by any PlatformEntity.ncmObjects`,
    );
  }
});

Deno.test('every PhilV3CitationKind in PHIL_V3_CITATION_KINDS resolves to an entity', () => {
  for (const kind of PHIL_V3_CITATION_KINDS) {
    const entity = getEntityByCitationKind(kind);
    assert(
      entity !== null,
      `PhilV3CitationKind "${kind}" did not resolve via getEntityByCitationKind`,
    );
  }
  assertEquals(getEntityByCitationKind('financial')?.id, 'financial_transactions');
  assertEquals(getEntityByCitationKind('transaction')?.id, 'financial_transactions');
  assertEquals(getEntityByCitationKind('fund')?.id, 'financial_transactions');
  assertEquals(getEntityByCitationKind('budget')?.id, 'financial_transactions');
  assertEquals(getEntityByCitationKind('ledger')?.id, 'organization');
  assertEquals(getEntityByCitationKind('outcome')?.id, 'programs');
  assertEquals(getEntityByCitationKind('grant_allocation')?.id, 'grants');
  assertEquals(getEntityByCitationKind('past_answer')?.id, 'grants');
});

Deno.test('record-kind projections match recordKinds.ts with 100% parity', () => {
  const domainMap = buildDomainRecordKindProjection();
  assertEquals(domainMap, { donors: 'donors', finance: 'finance' });
  for (const [domain, expectedKind] of Object.entries(domainMap)) {
    assertEquals(kindForCapability({ name: 'synthetic_cap', domain }), expectedKind);
  }

  const overrides = buildCapabilityRecordKindOverrides();
  assertEquals(overrides, { list_volunteers: 'volunteers', get_integration_status: null });
  for (const [capName, expectedKind] of Object.entries(overrides)) {
    assertEquals(kindForCapability({ name: capName, domain: 'finance' }), expectedKind);
  }

  const skillMap = buildSkillRecordKindProjection();
  assertEquals(skillMap, SKILL_RECORD_KIND);
  for (const [skillName, expectedKind] of Object.entries(skillMap)) {
    assertEquals(kindForSkill(skillName), expectedKind);
  }

  const toolMap = buildToolRecordKindProjection();
  for (const [toolName, expectedKind] of Object.entries(toolMap)) {
    assertEquals(kindForToolName(toolName), expectedKind);
  }

  const trailProjection = buildTrailPrefixProjection();
  assertEquals(
    trailProjection.map(([re, kind]) => [re.source, kind]),
    [
      ['^(donation|gift|pledge|donor)\\.', 'donors'],
      [
        '^(transaction|expense|fund|budget|payroll|invoice|ledger|journal|reconciliation)\\.',
        'finance',
      ],
      ['^volunteer\\.', 'volunteers'],
    ],
  );

  const sampleEvents = [
    'donation.created',
    'gift.received',
    'pledge.updated',
    'donor.merged',
    'transaction.posted',
    'expense.approved',
    'fund.created',
    'budget.updated',
    'payroll.run',
    'invoice.paid',
    'ledger.adjusted',
    'journal.posted',
    'reconciliation.completed',
    'volunteer.shift_logged',
    'program.created',
    'grant.submitted',
  ];
  for (const eventType of sampleEvents) {
    let projectedKind = null;
    for (const [re, kind] of trailProjection) {
      if (re.test(eventType)) {
        projectedKind = kind;
        break;
      }
    }
    assertEquals(projectedKind, kindForTrailEvent(eventType), `parity mismatch on ${eventType}`);
  }
});

Deno.test('buildToolSurfaceProjection matches TOOL_SURFACE_MAP with 100% parity', () => {
  const projected = buildToolSurfaceProjection();
  assertEquals(projected, TOOL_SURFACE_MAP);
  assertEquals(resolveEntitySurfaceLabel('donations'), 'Donors');
  assertEquals(resolveEntitySurfaceLabel('financial_transactions'), 'Finance');
  assertEquals(resolveEntitySurfaceLabel('programs'), 'Programs');
  assertEquals(resolveEntitySurfaceLabel('grants'), 'Grants');
  assertEquals(resolveEntitySurfaceLabel('campaigns'), 'Campaigns');
  assertEquals(resolveEntitySurfaceLabel('team'), 'Team');
  assertEquals(resolveEntitySurfaceLabel('organization'), 'Home');
  assertEquals(resolveEntitySurfaceLabel('events'), 'Events');
});
