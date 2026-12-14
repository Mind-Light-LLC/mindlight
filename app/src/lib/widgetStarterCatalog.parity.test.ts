/**
 * Drift guard for the browser mirror of the Edge starter catalog. The Edge
 * module is loaded by URL at test time (Vitest resolves its `.ts` specifiers),
 * so the comparison is the whole data, not a text match.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STARTER_TASKS } from './widgetStarterCatalog';

const EDGE_FILE = resolve(__dirname, '../../supabase/functions/_shared/widgets/starterCatalog.ts');

describe('widgetStarterCatalog mirrors the Edge starter catalog', () => {
  it('is deep-equal to STARTER_TASKS on Edge, in order', async () => {
    const edge = (await import(/* @vite-ignore */ pathToFileURL(EDGE_FILE).href)) as {
      STARTER_TASKS: unknown;
    };
    expect(Array.isArray(edge.STARTER_TASKS)).toBe(true);
    expect(STARTER_TASKS).toEqual(edge.STARTER_TASKS);
  });

  it('has unique ids and unique titles per tab', () => {
    expect(new Set(STARTER_TASKS.map((t) => t.id)).size).toBe(STARTER_TASKS.length);
    const keys = STARTER_TASKS.map((t) => `${t.descriptor.tab}:${t.descriptor.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
