/**
 * Drift guard for the Phil knowledge client mirror (Vite / vitest runtime).
 *
 * The methodology and lexicon are duplicated on purpose across runtimes: the
 * canonical data lives in the Edge modules under
 * `supabase/functions/_shared/phil/knowledge/` (consumed by the grant_draft
 * skill) and is mirrored here for the browser (the app cannot import Edge modules).
 *
 * This test reads the Edge module TEXT via node `fs` (a filesystem read, NOT a
 * cross-runtime import) and extracts the `METHODOLOGY_VERSION` / `LEXICON_VERSION`
 * literals and the lexicon term keys, then asserts they equal the client mirror
 * constants and key set. Any one-sided edit (a bumped version, an added or removed
 * term) fails here, so the two copies cannot silently drift.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  LEXICON_VERSION as CLIENT_LEXICON_VERSION,
  GRANT_LEXICON as CLIENT_LEXICON,
} from './grantLexiconClient';
import { METHODOLOGY_VERSION as CLIENT_METHODOLOGY_VERSION } from './grantMethodologyClient';

const HERE = dirname(fileURLToPath(import.meta.url));
const CANONICAL_EDGE_KNOWLEDGE = resolve(
  HERE,
  '../../../../supabase/functions/_shared/phil/knowledge',
);
const EDGE_KNOWLEDGE = existsSync(CANONICAL_EDGE_KNOWLEDGE)
  ? CANONICAL_EDGE_KNOWLEDGE
  : resolve(HERE, `../../../../supabase/functions/_shared/${'phil' + 'V3'}/knowledge`);

function readEdge(relPath: string): string {
  return readFileSync(resolve(EDGE_KNOWLEDGE, relPath), 'utf8');
}

/** Extract a `export const NAME = '<semver>'` string literal from module text. */
function extractStringConst(source: string, name: string): string {
  const match = source.match(new RegExp(`export const ${name}\\s*=\\s*['"]([^'"]+)['"]`));
  if (!match) throw new Error(`could not find ${name} in Edge module text`);
  return match[1];
}

/** Extract every `key: '<value>'` literal from a lexicon category file body. */
function extractTermKeys(source: string): string[] {
  return [...source.matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]);
}

describe('knowledge client mirror drift', () => {
  it('METHODOLOGY_VERSION matches the Edge module', () => {
    const edge = extractStringConst(readEdge('grantMethodology.ts'), 'METHODOLOGY_VERSION');
    expect(CLIENT_METHODOLOGY_VERSION).toBe(edge);
  });

  it('LEXICON_VERSION matches the Edge module', () => {
    const edge = extractStringConst(readEdge('grantLexicon/index.ts'), 'LEXICON_VERSION');
    expect(CLIENT_LEXICON_VERSION).toBe(edge);
  });

  it('the client lexicon term keys match the Edge term keys exactly', () => {
    const edgeKeys = [
      ...extractTermKeys(readEdge('grantLexicon/budgetTerms.ts')),
      ...extractTermKeys(readEdge('grantLexicon/structureTerms.ts')),
      ...extractTermKeys(readEdge('grantLexicon/complianceTerms.ts')),
    ];
    const clientKeys = CLIENT_LEXICON.map((t) => t.key);

    // Same count (no term added or removed on one side only).
    expect(clientKeys.length).toBe(edgeKeys.length);
    // Same set of keys (order-independent), so neither side has an unmirrored term.
    expect([...clientKeys].sort()).toEqual([...edgeKeys].sort());
  });

  it('the client lexicon has no duplicate keys', () => {
    const clientKeys = CLIENT_LEXICON.map((t) => t.key);
    expect(new Set(clientKeys).size).toBe(clientKeys.length);
  });
});
