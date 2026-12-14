import { describe, expect, it } from 'vitest';
import {
  GENESIS_CARD_KEY_PATTERN,
  GENESIS_FORBIDDEN_BODY_KEYS,
  GENESIS_MAX_BODY_BYTES,
  GENESIS_MAX_CATALOG_KEYS,
  GENESIS_MAX_COLUMNS,
  GENESIS_MAX_SHEET_BYTES,
  type GenesisAudience,
  type GenesisCannotBuild,
  type GenesisProposalV1,
} from './genesisContract';
import { parseGenesisResponse } from './parseGenesisResponse';

const PROVENANCE = {
  provider: 'openai' as const,
  modelId: 'phil-31b-lam-ops',
  promptSha256: 'a'.repeat(64),
  proposedAt: '2026-12-02T18:00:00.000Z',
};

const VALID_PROPOSAL: GenesisProposalV1 = {
  version: 1,
  kind: 'proposal',
  name: 'Housing Placements',
  iconId: 'housing',
  colorId: 'cyan',
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      reason: 'Shows how many households sit at each step between referral and a lease.',
      source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
      spec: { kind: 'view', dataset: 'cases_caseload', mark: 'funnel' },
    },
    {
      key: 'placements-vs-contract',
      title: 'Placements vs county contract',
      reason: 'Compares placements made with the number your county contract expects.',
      source: { kind: 'new_list', listName: 'Placements' },
      spec: { kind: 'list', listName: 'Placements', mark: 'meters' },
    },
    {
      key: 'landlords-to-call',
      title: 'Landlords to call',
      reason: 'Lists landlords from your sheet so follow-ups are easy to track.',
      source: { kind: 'sheet', fileName: 'Landlords.xlsx', rowCount: 214 },
      spec: { kind: 'list', listName: 'Landlords', mark: 'table' },
    },
    {
      key: 'grants-paying-for-placements',
      title: 'Grants paying for placements',
      reason: 'Shows which grants cover each placement.',
      source: {
        kind: 'record',
        page: 'grants',
        fromLabel: 'Grants',
        count: { value: 3, noun: 'awards' },
      },
      spec: { kind: 'view', dataset: 'grants_portfolio', mark: 'sankey' },
    },
  ],
  cannotShow: [
    {
      topic: 'Unit inspections',
      reason: 'no_data_source',
      detail: 'No record or list holds unit inspections yet.',
    },
  ],
  provenance: PROVENANCE,
};

describe('parseGenesisResponse', () => {
  it('accepts a valid housing proposal', () => {
    const result = parseGenesisResponse(VALID_PROPOSAL, {
      catalogKeys: ['intake', 'enrolled', 'waitlist'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(VALID_PROPOSAL);
    }
  });

  it('accepts a valid cannot_build response', () => {
    const cannotBuild: GenesisCannotBuild = {
      version: 1,
      kind: 'cannot_build',
      reason: 'Phil can show records and lists inside your workspace.',
      provenance: PROVENANCE,
    };
    const result = parseGenesisResponse(cannotBuild);
    expect(result).toEqual({ ok: true, value: cannotBuild });
  });

  it('rejects an unknown iconId or colorId', () => {
    const badIcon = parseGenesisResponse({
      ...VALID_PROPOSAL,
      iconId: '<script>alert(1)</script>',
    });
    expect(badIcon.ok).toBe(false);

    const badColor = parseGenesisResponse({
      ...VALID_PROPOSAL,
      colorId: 'hotpink',
    });
    expect(badColor.ok).toBe(false);
  });

  it('rejects more than 8 cards', () => {
    const nineCards = Array.from({ length: 9 }, (_, i) => ({
      ...VALID_PROPOSAL.cards[0],
      key: `card-${i}`,
    }));
    const result = parseGenesisResponse({ ...VALID_PROPOSAL, cards: nineCards });
    expect(result.ok).toBe(false);
  });

  it('rejects a card key that fails GENESIS_CARD_KEY_PATTERN or duplicates another key', () => {
    expect(GENESIS_CARD_KEY_PATTERN.test('Bad Key!')).toBe(false);
    const badKey = parseGenesisResponse({
      ...VALID_PROPOSAL,
      cards: [{ ...VALID_PROPOSAL.cards[0], key: 'Bad Key!' }],
    });
    expect(badKey.ok).toBe(false);

    const dupKey = parseGenesisResponse({
      ...VALID_PROPOSAL,
      cards: [VALID_PROPOSAL.cards[0], VALID_PROPOSAL.cards[0]],
    });
    expect(dupKey.ok).toBe(false);
  });

  it('rejects a registry key not in catalogKeys', () => {
    const registryCard = {
      key: 'secret-card',
      title: 'Secret card',
      reason: 'Attempts to use an unregistered card key.',
      source: { kind: 'record' as const, page: 'programs' as const, fromLabel: 'Programs' },
      spec: { kind: 'registry' as const, key: 'not-in-catalog' },
    };
    const rejected = parseGenesisResponse(
      { ...VALID_PROPOSAL, cards: [registryCard] },
      { catalogKeys: ['intake', 'enrolled'] },
    );
    expect(rejected.ok).toBe(false);

    const allowed = parseGenesisResponse(
      {
        ...VALID_PROPOSAL,
        cards: [{ ...registryCard, spec: { kind: 'registry', key: 'intake' } }],
      },
      { catalogKeys: ['intake', 'enrolled'] },
    );
    expect(allowed.ok).toBe(true);
  });

  it('rejects a list spec without a listName and a title over 80 characters', () => {
    const emptyListName = parseGenesisResponse({
      ...VALID_PROPOSAL,
      cards: [
        {
          ...VALID_PROPOSAL.cards[1],
          spec: { kind: 'list', listName: '', mark: 'meters' },
        },
      ],
    });
    expect(emptyListName.ok).toBe(false);

    const longTitle = parseGenesisResponse({
      ...VALID_PROPOSAL,
      cards: [{ ...VALID_PROPOSAL.cards[0], title: 'x'.repeat(81) }],
    });
    expect(longTitle.ok).toBe(false);
  });

  it('moves cards with unknown dataset, mark, or spec kind into cannotShow instead of failing', () => {
    const unknownDataset = parseGenesisResponse({
      ...VALID_PROPOSAL,
      cards: [
        VALID_PROPOSAL.cards[0],
        {
          ...VALID_PROPOSAL.cards[0],
          key: 'secret-payroll',
          title: 'Secret payroll',
          spec: { kind: 'view', dataset: 'secret_payroll', mark: 'table' },
        },
      ],
    });
    expect(unknownDataset.ok).toBe(true);
    if (unknownDataset.ok && unknownDataset.value.kind === 'proposal') {
      expect(unknownDataset.value.cards).toHaveLength(1);
      expect(unknownDataset.value.cannotShow).toHaveLength(2);
      expect(unknownDataset.value.cannotShow[1]).toMatchObject({
        topic: 'Secret payroll',
        reason: 'unsupported',
      });
    }
  });

  it('exposes bounded contract limits and forbidden keys', () => {
    const defaultAudience: GenesisAudience = 'all_allowed';
    expect(defaultAudience).toBe('all_allowed');
    expect(GENESIS_FORBIDDEN_BODY_KEYS).toEqual(['rows', 'values', 'cells']);
    expect(GENESIS_MAX_BODY_BYTES).toBe(16384);
    expect(GENESIS_MAX_COLUMNS).toBe(40);
    expect(GENESIS_MAX_SHEET_BYTES).toBe(5242880);
    expect(GENESIS_MAX_CATALOG_KEYS).toBe(80);
  });
});
