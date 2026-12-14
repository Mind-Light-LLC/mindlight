import { describe, expect, it } from 'vitest';
import type { GenesisProposalV1 } from './genesisTypes';
import {
  createInitialGenesisState,
  genesisReducer,
  type GenesisAction,
  type GenesisState,
} from './genesisReducer';

const SAMPLE_PROPOSAL: GenesisProposalV1 = {
  version: 1,
  kind: 'proposal',
  name: 'Housing Placements',
  iconId: 'housing',
  colorId: 'cyan',
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      reason: 'Shows households by stage.',
      source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
      spec: { kind: 'view', dataset: 'cases_caseload', mark: 'funnel' },
    },
    {
      key: 'landlords-to-call',
      title: 'Landlords to call',
      reason: 'Lists landlords from your sheet.',
      source: { kind: 'sheet', fileName: 'Landlords.xlsx', rowCount: 214 },
      spec: { kind: 'list', listName: 'Landlords', mark: 'table' },
    },
  ],
  cannotShow: [
    {
      topic: 'Unit inspections',
      reason: 'no_data_source',
      detail: 'No record holds unit inspections yet.',
    },
  ],
  provenance: {
    provider: 'openai',
    modelId: 'fixture-model',
    promptSha256: 'a'.repeat(64),
    proposedAt: '2026-12-02T18:00:00.000Z',
  },
};

function runSequence(initial: GenesisState, actions: readonly GenesisAction[]): GenesisState {
  return actions.reduce(genesisReducer, initial);
}

describe('genesisReducer', () => {
  const transitionTable: readonly {
    label: string;
    setup: readonly GenesisAction[];
    action: GenesisAction;
    expectedPhase: GenesisState['phase'];
  }[] = [
    {
      label: 'idle + ASK_PHIL (with description) -> proposing',
      setup: [{ type: 'EDIT_DESCRIPTION', value: 'Track housing placements' }],
      action: { type: 'ASK_PHIL', requestId: 1 },
      expectedPhase: 'proposing',
    },
    {
      label: 'idle + ASK_PHIL (empty) -> stays idle',
      setup: [],
      action: { type: 'ASK_PHIL', requestId: 1 },
      expectedPhase: 'idle',
    },
    {
      label: 'idle + CREATE (with name) -> confirming',
      setup: [{ type: 'EDIT_NAME', value: 'Housing' }],
      action: { type: 'CREATE' },
      expectedPhase: 'confirming',
    },
    {
      label: 'proposing + PROPOSAL_OK -> proposed',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
      ],
      action: { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
      expectedPhase: 'proposed',
    },
    {
      label: 'proposing + PROPOSAL_CANNOT_BUILD -> cannot_build',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Send emails automatically' },
        { type: 'ASK_PHIL', requestId: 1 },
      ],
      action: { type: 'PROPOSAL_CANNOT_BUILD', requestId: 1, reason: 'Cannot send email.' },
      expectedPhase: 'cannot_build',
    },
    {
      label: 'proposing + PROPOSAL_FAILED -> error',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
      ],
      action: { type: 'PROPOSAL_FAILED', requestId: 1, code: 'quota_exhausted' },
      expectedPhase: 'error',
    },
    {
      label: 'proposing + ABORT -> idle',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
      ],
      action: { type: 'ABORT' },
      expectedPhase: 'idle',
    },
    {
      label: 'proposed + TOGGLE_CARD -> editing',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
        { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
      ],
      action: { type: 'TOGGLE_CARD', key: 'households-searching', checked: false },
      expectedPhase: 'editing',
    },
    {
      label: 'confirming + CREATE_OK -> saved',
      setup: [{ type: 'EDIT_NAME', value: 'Housing' }, { type: 'CREATE' }],
      action: { type: 'CREATE_OK' },
      expectedPhase: 'saved',
    },
    {
      label: 'confirming + CREATE_FAILED -> error (returns to editing when proposal exists)',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
        { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
        { type: 'CREATE' },
      ],
      action: { type: 'CREATE_FAILED', code: 'create_failed' },
      expectedPhase: 'error',
    },
    {
      label: 'cannot_build + EDIT_DESCRIPTION -> idle',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Auto email' },
        { type: 'ASK_PHIL', requestId: 1 },
        { type: 'PROPOSAL_CANNOT_BUILD', requestId: 1, reason: 'No email' },
      ],
      action: { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      expectedPhase: 'idle',
    },
    {
      label: 'error + DISMISS -> returns to errorReturnTo',
      setup: [
        { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
        { type: 'ASK_PHIL', requestId: 1 },
        { type: 'PROPOSAL_FAILED', requestId: 1, code: 'unavailable' },
      ],
      action: { type: 'DISMISS' },
      expectedPhase: 'idle',
    },
  ];

  it.each(transitionTable)('$label', ({ setup, action, expectedPhase }) => {
    const start = runSequence(createInitialGenesisState(), setup);
    const next = genesisReducer(start, action);
    expect(next.phase).toBe(expectedPhase);
  });

  it('ignores stale PROPOSAL_OK with mismatched requestId', () => {
    const proposing = runSequence(createInitialGenesisState(), [
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 2 },
    ]);
    const ignored = genesisReducer(proposing, {
      type: 'PROPOSAL_OK',
      requestId: 1,
      proposal: SAMPLE_PROPOSAL,
    });
    expect(ignored.phase).toBe('proposing');
    expect(ignored.proposal).toBeNull();
  });

  it('preserves user-touched name, icon, and color when a new proposal arrives', () => {
    const state = runSequence(createInitialGenesisState(), [
      { type: 'EDIT_NAME', value: 'My Custom Name' },
      { type: 'EDIT_COLOR', colorId: 'emerald' },
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 1 },
      { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
    ]);
    expect(state.name).toBe('My Custom Name');
    expect(state.colorId).toBe('emerald');
    expect(state.iconId).toBe('housing');
  });

  it('moves list and sheet cards to cannotShow when capabilities.customLists is false', () => {
    const state = runSequence(createInitialGenesisState({ customLists: false }), [
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 1 },
      { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
    ]);
    expect(state.cards.map((c) => c.key)).toEqual(['households-searching']);
    expect(state.cannotShow.map((c) => c.topic)).toEqual(['Unit inspections', 'Landlords to call']);
  });

  it('allows CONVERT_CANNOT_SHOW only when customLists capability is enabled', () => {
    const blocked = runSequence(createInitialGenesisState({ customLists: false }), [
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 1 },
      { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
      { type: 'CONVERT_CANNOT_SHOW', topic: 'Unit inspections' },
    ]);
    expect(blocked.cards.some((c) => c.title === 'Unit inspections')).toBe(false);

    const allowed = runSequence(createInitialGenesisState({ customLists: true }), [
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 1 },
      { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
      { type: 'CONVERT_CANNOT_SHOW', topic: 'Unit inspections' },
    ]);
    const converted = allowed.cards.find((c) => c.title === 'Unit inspections');
    expect(converted).toBeDefined();
    expect(converted?.origin).toBe('user');
    expect(allowed.cannotShow).toHaveLength(0);
  });

  it('keeps edits intact when CREATE_FAILED occurs', () => {
    const state = runSequence(createInitialGenesisState({ customLists: true }), [
      { type: 'EDIT_DESCRIPTION', value: 'Track housing' },
      { type: 'ASK_PHIL', requestId: 1 },
      { type: 'PROPOSAL_OK', requestId: 1, proposal: SAMPLE_PROPOSAL },
      { type: 'EDIT_NAME', value: 'Edited Housing' },
      { type: 'CREATE' },
      { type: 'CREATE_FAILED', code: 'create_failed' },
    ]);
    expect(state.phase).toBe('error');
    expect(state.errorReturnTo).toBe('editing');
    expect(state.name).toBe('Edited Housing');
  });
});
