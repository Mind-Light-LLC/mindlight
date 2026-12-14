import { describe, expect, it } from 'vitest';
import {
  CONNECTORS,
  CONNECTOR_TYPES,
  connectorsByType,
  matchesConnectorQuery,
  resolveConnectorModalMeta,
  syncConnectors,
} from './catalog';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { CONNECTOR_LOGOS } from './logos';
import { LAUNCHER_PROVIDER_KEYS } from '@features/financials';

describe('connector catalog', () => {
  it('has no duplicate keys', () => {
    const seen = new Map<string, number>();
    CONNECTORS.forEach((c) => seen.set(c.key, (seen.get(c.key) ?? 0) + 1));
    const dupes = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k);
    expect(dupes).toEqual([]);
  });

  /**
   * The one invariant this whole design rests on.
   *
   * `useConnectLauncher.connect()` ends in an alert saying the connection is
   * unavailable. So a row marked `sync` whose key that switch does not handle
   * ships a Connect button that fails 100% of the time, which is exactly the
   * defect the launcher's own header records having already happened once with
   * the old "brokered" list. Catching it here means the catalog can grow to any
   * size without anyone re-deriving which keys are real.
   */
  it('offers Connect only for providers the launcher can actually start', () => {
    const allowedKeys = new Set([...LAUNCHER_PROVIDER_KEYS, 'monday']);
    const unhonourable = syncConnectors()
      .map((c) => c.key)
      .filter((key) => !allowedKeys.has(key));
    expect(unhonourable).toEqual([]);
    const monday = CONNECTORS.find((c) => c.key === 'monday');
    expect(monday?.status).toBe('live');
    expect(monday?.connect).toBe('sync');
    expect(monday?.auth).toBe('api_key');
  });

  it('gives every non-sync connector the export path instead', () => {
    const stranded = CONNECTORS.filter((c) => c.connect !== 'sync' && c.connect !== 'import');
    expect(stranded).toEqual([]);
  });

  it('only uses declared types, and every declared type has members', () => {
    const declared = new Set(CONNECTOR_TYPES.map((t) => t.type));
    expect(CONNECTORS.filter((c) => !declared.has(c.type))).toEqual([]);
    expect(connectorsByType()).toHaveLength(CONNECTOR_TYPES.length);
  });

  it('maps logos only to connectors that exist', () => {
    const keys = new Set(CONNECTORS.map((c) => c.key));
    const orphans = Object.keys(CONNECTOR_LOGOS).filter((k) => !keys.has(k));
    expect(orphans).toEqual([]);
  });

  /**
   * The reverse of the check above, and the one that actually breaks a render.
   *
   * A key pointing at a path that is not on disk does not throw: `ConnectorMark`
   * catches `onError` and falls back to the monogram, so the card looks merely
   * plain rather than broken. That is good runtime behavior and a terrible
   * signal, because a typo'd path and a deliberate monogram are indistinguishable
   * on screen. Nineteen paths were added at once on 2026-08-27; this asserts
   * every one of them resolves.
   */
  it('points every mapped logo at a file that exists', () => {
    const missing = Object.entries(CONNECTOR_LOGOS).filter(
      ([, assetPath]) => !existsSync(join(process.cwd(), 'public', assetPath)),
    );
    expect(missing).toEqual([]);
  });

  it('finds sector tools by vendor, old name, and job', () => {
    const find = (q: string) =>
      CONNECTORS.filter((c) => matchesConnectorQuery(c, q)).map((c) => c.key);

    expect(find('link2feed')).toContain('link2feed');
    expect(find('food bank')).toContain('primarius');
    expect(find('bonterra')).toContain('apricot');
    expect(find('pww')).toContain('primarius');
    expect(find('meals on wheels')).toContain('servtracker');
    expect(find('hud')).toContain('clarityhmis');
    expect(find('spreadsheet')).toContain('spreadsheet');
  });

  it('matches everything on an empty query', () => {
    expect(CONNECTORS.filter((c) => matchesConnectorQuery(c, '   '))).toHaveLength(
      CONNECTORS.length,
    );
  });

  it('provides rich modal metadata for the featured connectors and defaults for the rest', () => {
    const byKey = new Map(CONNECTORS.map((c) => [c.key, c]));
    const qb = resolveConnectorModalMeta(byKey.get('quickbooks')!);
    expect(qb.subtitle).toBe('Books, budgets & 990 lines');
    expect(qb.destination).toBe('Finance');
    expect(qb.badgeAbbr).toBe('QB');
    expect(qb.metrics).toEqual([]);
    expect(qb.recentItems).toEqual([]);

    const sub = resolveConnectorModalMeta(byKey.get('submittable')!);
    expect(sub.subtitle).toBe('Past grant applications & awards');
    expect(sub.destination).toBe('Grants');
    expect(sub.badgeAbbr).toBe('S');

    const zeffy = resolveConnectorModalMeta(byKey.get('zeffy')!);
    expect(zeffy.subtitle).toBe('Online donations & ticket sales');
    expect(zeffy.destination).toBe('Donors');
    expect(zeffy.badgeAbbr).toBe('Z');

    const bloomerang = resolveConnectorModalMeta(byKey.get('bloomerang')!);
    expect(bloomerang.subtitle).toBe('Donor records & giving history');
    expect(bloomerang.destination).toBe('Donors');
    expect(bloomerang.badgeAbbr).toBe('B');

    const stripe = resolveConnectorModalMeta(byKey.get('stripe')!);
    expect(stripe.destination).toBe('Finance');
    expect(stripe.metrics).toEqual([]);
    expect(stripe.recentItems).toEqual([]);

    for (const spec of CONNECTORS) {
      const meta = resolveConnectorModalMeta(spec);
      expect(meta.metrics).toEqual([]);
      expect(meta.recentItems).toEqual([]);
    }
  });
});
