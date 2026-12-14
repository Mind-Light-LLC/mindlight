import {
  assert,
  assertEquals,
  assertStrictEquals,
} from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import {
  CITATION_ENTITY_META,
  CITATION_KIND_ALIASES,
  getCitationEntityMeta,
  isPhilCitation,
  normalizeCitationKind,
  normalizePhilCitation,
  PHIL_CITATION_KINDS,
  type PhilCitation,
  type PhilCitationKind,
  pipelineRefId,
} from './citation.ts';
import {
  canonicalCitationKey,
  canonicalMarkerToKey,
  citationKey,
  markerToKey,
} from './skills/assist.io.ts';

Deno.test('normalizeCitationKind | maps financial alias to transaction case-insensitively', () => {
  assertEquals(CITATION_KIND_ALIASES.financial, 'transaction');
  assertEquals(normalizeCitationKind('financial'), 'transaction');
  assertEquals(normalizeCitationKind('Financial'), 'transaction');
  assertEquals(normalizeCitationKind('  FINANCIAL  '), 'transaction');
  assertEquals(normalizeCitationKind('transaction'), 'transaction');
  assertEquals(normalizeCitationKind('donation'), 'donation');
  assertEquals(normalizeCitationKind('  Grant_Application '), 'grant_application');
});

Deno.test(
  'normalizePhilCitation | converts financial citations to transaction and preserves fields',
  () => {
    const financialFull: PhilCitation = {
      kind: 'financial',
      transactionId: 'tx_123',
      field: 'amount',
      sourceClass: 'verified_internal',
    };
    const normalizedFull = normalizePhilCitation(financialFull);
    assertEquals(normalizedFull, {
      kind: 'transaction',
      transactionId: 'tx_123',
      field: 'amount',
      sourceClass: 'verified_internal',
    });

    const financialMinimal: PhilCitation = {
      kind: 'financial',
      transactionId: 'tx_456',
    };
    const normalizedMinimal = normalizePhilCitation(financialMinimal);
    assertEquals(normalizedMinimal, {
      kind: 'transaction',
      transactionId: 'tx_456',
    });
    assertEquals('field' in normalizedMinimal, false);
    assertEquals('sourceClass' in normalizedMinimal, false);

    const donation: PhilCitation = {
      kind: 'donation',
      donationId: 'don_789',
      field: 'amount',
    };
    assertStrictEquals(normalizePhilCitation(donation), donation);
  },
);

Deno.test(
  'canonicalCitationKey + canonicalMarkerToKey | unify financial and transaction references',
  () => {
    const financialCitation: PhilCitation = {
      kind: 'financial',
      transactionId: 'tx_123',
    };
    const transactionCitation: PhilCitation = {
      kind: 'transaction',
      transactionId: 'tx_123',
    };

    assertEquals(citationKey(financialCitation), 'financial:tx_123');
    assertEquals(citationKey(transactionCitation), 'transaction:tx_123');
    assertEquals(markerToKey('financial:tx_123'), 'financial:tx_123');

    assertEquals(canonicalCitationKey(financialCitation), 'transaction:tx_123');
    assertEquals(canonicalCitationKey(transactionCitation), 'transaction:tx_123');
    assertEquals(canonicalMarkerToKey('[financial:tx_123]'), 'transaction:tx_123');
    assertEquals(canonicalMarkerToKey('financial:tx_123'), 'transaction:tx_123');
    assertEquals(canonicalMarkerToKey('[transaction:tx_123]'), 'transaction:tx_123');
    assertEquals(canonicalMarkerToKey('transaction:tx_123'), 'transaction:tx_123');

    assertEquals(
      canonicalMarkerToKey('[financial:tx_123]'),
      canonicalCitationKey(transactionCitation),
    );
    assertEquals(
      canonicalMarkerToKey('[transaction:tx_123]'),
      canonicalCitationKey(financialCitation),
    );
    assertEquals(canonicalMarkerToKey('[donation:don_1]'), 'donation:don_1');
    assertEquals(canonicalMarkerToKey('invalid_marker'), null);
  },
);

Deno.test(
  'getCitationEntityMeta | returns identical metadata for financial and transaction and covers all row-backed kinds',
  () => {
    const financialMeta = getCitationEntityMeta('financial');
    const transactionMeta = getCitationEntityMeta('transaction');
    assertEquals(financialMeta, {
      table: 'financial_transactions',
      primaryKey: 'id',
      amountColumns: ['amount'],
    });
    assertEquals(financialMeta, transactionMeta);

    const rowBackedKinds: readonly PhilCitationKind[] = [
      'program',
      'outcome',
      'opportunity',
      'chunk',
      'foundation',
      'financial',
      'transaction',
      'donation',
      'event',
      'campaign',
      'team',
      'nonprofit',
      'sector',
      'grant_allocation',
      'grant',
      'past_answer',
      'grant_application',
      'fund',
      'budget',
      'assertion',
    ];

    for (const kind of rowBackedKinds) {
      const meta = getCitationEntityMeta(kind);
      assert(meta !== null, `Expected entity metadata for row-backed kind ${kind}`);
      assert(meta.table.length > 0, `Expected non-empty table for ${kind}`);
      assertEquals(meta.primaryKey, 'id');
      assert(Array.isArray(meta.amountColumns), `Expected amountColumns array for ${kind}`);
      assert(CITATION_ENTITY_META[kind] !== undefined, `Expected CITATION_ENTITY_META[${kind}]`);
    }

    const nonRowKinds: readonly PhilCitationKind[] = ['ledger', 'user', 'web', 'aggregate'];
    for (const kind of nonRowKinds) {
      assertEquals(getCitationEntityMeta(kind), null);
    }

    assertEquals(rowBackedKinds.length + nonRowKinds.length, PHIL_CITATION_KINDS.length);
  },
);

Deno.test('isPhilCitation + pipelineRefId | validate citation shapes and pipeline ids', () => {
  assert(isPhilCitation({ kind: 'financial', transactionId: 'tx_1' }));
  assert(isPhilCitation({ kind: 'transaction', transactionId: 'tx_1', period: '2026-Q1' }));
  assert(isPhilCitation({ kind: 'grant_application', applicationId: 'app_1' }));
  assert(isPhilCitation({ kind: 'fund', fundId: 'fund_1' }));
  assert(isPhilCitation({ kind: 'budget', budgetId: 'bud_1' }));
  assert(isPhilCitation({ kind: 'aggregate', read: 'list_recent_donations' }));
  assertEquals(isPhilCitation({ kind: 'financial', transactionId: '   ' }), false);
  assertEquals(isPhilCitation({ kind: 'unknown', id: '1' }), false);
  assertEquals(isPhilCitation(null), false);

  assertEquals(pipelineRefId({ kind: 'grant_application', applicationId: 'app_1' }), 'app_1');
  assertEquals(pipelineRefId({ kind: 'fund', fundId: 'fund_1' }), 'fund_1');
  assertEquals(pipelineRefId({ kind: 'budget', budgetId: 'bud_1' }), 'bud_1');
  assertEquals(
    pipelineRefId({ kind: 'aggregate', read: 'get_giving_summary' }),
    'get_giving_summary',
  );
  assertEquals(pipelineRefId({ kind: 'transaction', transactionId: 'tx_1' }), '');
});
