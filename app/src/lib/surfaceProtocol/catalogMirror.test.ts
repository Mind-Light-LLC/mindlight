import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CATALOG_COMPONENT_NAMES, SURFACE_CATALOG, type CatalogEntry } from './catalog';

interface MirrorEntry {
  name: string;
  container: boolean;
  required: string[];
  optional: string[];
  bindings?: string[];
  choices?: Record<string, string[]>;
}

// Read only literal catalog data. The client never imports or executes server code.
function readEdgeMirror(): MirrorEntry[] {
  const canonicalPath = resolve('supabase/functions/_shared/phil/skills/buildSurface.io.ts');
  const path = existsSync(canonicalPath)
    ? canonicalPath
    : resolve(`supabase/functions/_shared/${'phil' + 'V3'}/skills/buildSurface.io.ts`);
  const source = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const constants = new Map<string, ts.Expression>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const item of statement.declarationList.declarations)
      if (ts.isIdentifier(item.name) && item.initializer)
        constants.set(item.name.text, item.initializer);
  }
  function literal(node: ts.Expression): unknown {
    if (ts.isStringLiteral(node)) return node.text;
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return literal(node.expression);
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (ts.isIdentifier(node)) {
      const value = constants.get(node.text);
      if (value) return literal(value);
    }
    if (ts.isObjectLiteralExpression(node))
      return Object.fromEntries(
        node.properties.map((prop) => {
          if (
            ts.isPropertyAssignment(prop) &&
            (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
          )
            return [prop.name.text, literal(prop.initializer)];
          throw new Error('The catalog must contain explicit literal properties.');
        }),
      );
    throw new Error('The catalog must remain static data.');
  }
  const mirror = constants.get('SURFACE_CATALOG_MIRROR');
  if (!mirror) throw new Error('The server catalog mirror is missing.');
  return literal(mirror) as MirrorEntry[];
}

const mirror = readEdgeMirror();

/**
 * Trusted safety-net surface components held in the client catalog for governed
 * verification and dual-control views before freeform `build_surface` prompts
 * emit them directly.
 */
const CLIENT_GOVERNED_ONLY = new Set<string>(['ProofStatusStrip', 'ApprovalGateBanner']);

describe('actual server catalog mirror', () => {
  it('names exactly the components mirrored for freeform server generation', () => {
    expect(mirror.map((entry) => entry.name)).toEqual(
      CATALOG_COMPONENT_NAMES.filter((name) => !CLIENT_GOVERNED_ONLY.has(name)),
    );
    for (const entry of mirror) {
      expect(CLIENT_GOVERNED_ONLY.has(entry.name)).toBe(false);
    }
  });
  it.each(mirror)('preserves the renderer contract for $name', (entry) => {
    const catalog = SURFACE_CATALOG[entry.name as keyof typeof SURFACE_CATALOG] as CatalogEntry;
    const props = Object.entries(catalog.props);
    expect([...entry.required].sort()).toEqual(
      props
        .filter(([, prop]) => prop.required)
        .map(([name]) => name)
        .sort(),
    );
    expect([...entry.optional].sort()).toEqual(
      props
        .filter(([, prop]) => !prop.required)
        .map(([name]) => name)
        .sort(),
    );
    expect([...(entry.bindings ?? [])].sort()).toEqual(
      props
        .filter(([, prop]) => prop.kind === 'binding')
        .map(([name]) => name)
        .sort(),
    );
    expect(entry.choices ?? {}).toEqual(
      Object.fromEntries(
        props.filter(([, prop]) => prop.oneOf).map(([name, prop]) => [name, prop.oneOf]),
      ),
    );
    expect(entry.container).toBe(Boolean(catalog.container));
  });
});
