import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Contract test: the canonical domain types at
 * supabase/functions/_shared/world-model/domain/types.ts must declare
 * the primitive types mirrored in src/api/domains/worldModelTypes.ts.
 *
 * This textually lints the canonical source to catch drift without
 * importing Deno modules into the Node test runner.
 */

const DOMAIN_TYPES_PATH = resolve(
  __dirname,
  '../../../supabase/functions/_shared/world-model/domain/types.ts',
);

const PROJECTIONS_PATH = resolve(
  __dirname,
  '../../../supabase/functions/_shared/world-model/domain/projections.ts',
);

const REGISTRY_TYPES_PATH = resolve(
  __dirname,
  '../../../supabase/functions/_shared/world-model/registry/types.ts',
);

const REQUIRED_DOMAIN_TYPES = [
  'EntityId',
  'ISODateTime',
  'ISODate',
  'MonetaryAmount',
  'BaseEntity',
  'Provenance',
  'Visibility',
  'LifecycleStatus',
];

const REQUIRED_PROJECTION_TYPES = [
  'PublicNonprofitProfile',
  'PublicProgramSummary',
  'PublicCampaignSummary',
  'PublicEventSummary',
];

const REQUIRED_REGISTRY_TYPES = ['CapabilityScope', 'CapabilityAccess', 'CapabilityResult'];

describe('worldModelTypes frontend/edge type contract', () => {
  it('canonical domain/types.ts exports all required primitive types', () => {
    const source = readFileSync(DOMAIN_TYPES_PATH, 'utf-8');
    for (const name of REQUIRED_DOMAIN_TYPES) {
      const pattern = new RegExp(`export\\s+type\\s+${name}\\b`);
      expect(pattern.test(source), `domain/types.ts must export type ${name}`).toBe(true);
    }
  });

  it('canonical domain/projections.ts exports all required projection types', () => {
    const source = readFileSync(PROJECTIONS_PATH, 'utf-8');
    for (const name of REQUIRED_PROJECTION_TYPES) {
      const pattern = new RegExp(`export\\s+type\\s+${name}\\b`);
      expect(pattern.test(source), `domain/projections.ts must export type ${name}`).toBe(true);
    }
  });

  it('canonical registry/types.ts exports scope and result types', () => {
    const source = readFileSync(REGISTRY_TYPES_PATH, 'utf-8');
    for (const name of REQUIRED_REGISTRY_TYPES) {
      const pattern = new RegExp(`export\\s+type\\s+${name}\\b`);
      expect(pattern.test(source), `registry/types.ts must export type ${name}`).toBe(true);
    }
  });

  it('canonical domain/types.ts has the required BaseEntity fields', () => {
    const source = readFileSync(DOMAIN_TYPES_PATH, 'utf-8');
    const block = extractTypeBlock(source, 'BaseEntity');
    expect(block, 'failed to find BaseEntity in domain/types.ts').not.toBeNull();
    for (const field of ['id:', 'createdAt:', 'updatedAt:']) {
      expect((block ?? '').includes(field), `BaseEntity missing field ${field}`).toBe(true);
    }
  });

  it('canonical registry/types.ts declares three-band scope model', () => {
    const source = readFileSync(REGISTRY_TYPES_PATH, 'utf-8');
    expect(source).toContain("'public'");
    expect(source).toContain("'workspace'");
    expect(source).toContain("'staff'");
  });
});

function extractTypeBlock(source: string, typeName: string): string | null {
  const start = source.indexOf(`export type ${typeName}`);
  if (start === -1) return null;
  const open = source.indexOf('{', start);
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(open, i + 1);
      }
    }
  }
  return null;
}
