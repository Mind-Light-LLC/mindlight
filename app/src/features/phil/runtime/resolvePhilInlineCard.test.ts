import { describe, expect, it } from 'vitest';
import type { PhilIntakeFormV1, PhilMessage } from '../types';
import type { PhilWorkBuilderLaunch } from '../workBuilder/types';
import {
  hasPhilInlineCard,
  resolvePhilInlineCard,
  resolvePhilInlineCards,
} from './resolvePhilInlineCard';

const sampleIntakeForm = {
  version: 1,
  domain: 'program',
  title: 'Create a program',
  fields: [],
} as unknown as PhilIntakeFormV1;

const sampleWorkBuilder = {
  kind: 'program',
  title: 'Program builder',
} as unknown as PhilWorkBuilderLaunch;

describe('resolvePhilInlineCards and hasPhilInlineCard', () => {
  it('returns empty for user messages even when draftAction is present', () => {
    const msg: PhilMessage = {
      role: 'user',
      content: 'Submit this grant',
      draftAction: { kind: 'grant_submit', applicationId: 'app-1' },
    };
    expect(resolvePhilInlineCards(msg)).toEqual([]);
    expect(resolvePhilInlineCard(msg)).toBeNull();
    expect(hasPhilInlineCard(msg)).toBe(false);
  });

  it('returns empty for plain prose assistant messages and malformed draftActions', () => {
    expect(resolvePhilInlineCards({ role: 'assistant', content: 'Hello there.' })).toEqual([]);
    expect(hasPhilInlineCard({ role: 'assistant', content: 'Hello there.' })).toBe(false);

    const malformed: PhilMessage = {
      role: 'assistant',
      content: 'Broken draft',
      draftAction: { kind: 'grant_submit', applicationId: '   ' },
    };
    expect(resolvePhilInlineCards(malformed)).toEqual([]);
    expect(hasPhilInlineCard(malformed)).toBe(false);

    const badVault: PhilMessage = {
      role: 'assistant',
      content: 'Bad vault domain',
      draftAction: {
        kind: 'platform_vault_login',
        providerKey: 'signupgenius',
        providerName: 'SignUpGenius',
        domain: 'javascript:alert(1)',
      },
    };
    expect(resolvePhilInlineCards(badVault)).toEqual([]);
  });

  it('resolves vault_login from draftAction and from URL fallback in content', () => {
    const fromDraft: PhilMessage = {
      role: 'assistant',
      content: 'Use the card below to sign in.',
      draftAction: {
        kind: 'platform_vault_login',
        providerKey: 'signupgenius',
        providerName: 'SignUpGenius',
        domain: 'signupgenius.com',
        syncSummary: 'Opens a secure form',
      },
    };
    const draftCards = resolvePhilInlineCards(fromDraft);
    expect(draftCards).toHaveLength(1);
    expect(draftCards[0]?.kind).toBe('vault_login');
    expect(hasPhilInlineCard(fromDraft)).toBe(true);

    const fromUrl: PhilMessage = {
      role: 'assistant',
      content:
        'Connect here: https://mindlight.studio/dashboard?vaultConnect=signupgenius&domain=signupgenius.com&name=SignUpGenius.',
    };
    const urlCards = resolvePhilInlineCards(fromUrl);
    expect(urlCards).toHaveLength(1);
    expect(urlCards[0]?.kind).toBe('vault_login');
    expect(hasPhilInlineCard(fromUrl)).toBe(true);
  });

  it('resolves connector_stack for platform_connector_stack payloads (Submittable + QuickBooks)', () => {
    const stackMsg: PhilMessage = {
      role: 'assistant',
      content: 'I pulled up both Submittable and QuickBooks below so you can connect them.',
      draftAction: {
        kind: 'platform_connector_stack',
        connectStackUrl:
          'https://mindlight.studio/dashboard?connectStack=submittable:adopted,quickbooks:mirrored',
        stack: [
          {
            providerKey: 'submittable',
            providerName: 'Submittable',
            domain: 'submittable.com',
            authKind: 'vault_credentials',
            authMode: 'browser_login',
            custody: 'adopted',
          },
          {
            providerKey: 'quickbooks',
            providerName: 'QuickBooks Online',
            domain: 'qbo.intuit.com',
            authKind: 'oauth',
            authMode: 'oauth',
            custody: 'mirrored',
          },
        ],
      },
    };
    const cards = resolvePhilInlineCards(stackMsg);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.kind).toBe('connector_stack');
    if (cards[0]?.kind === 'connector_stack') {
      expect(cards[0].action.items.map((item) => item.providerKey)).toEqual([
        'submittable',
        'quickbooks',
      ]);
      expect(cards[0].action.items.map((item) => item.providerName)).toEqual([
        'Submittable',
        'QuickBooks Online',
      ]);
    }
    expect(hasPhilInlineCard(stackMsg)).toBe(true);

    const fromProviders: PhilMessage = {
      role: 'assistant',
      content: 'Connect both tools below.',
      draftAction: {
        kind: 'platform_connector_stack',
        providers: ['submittable', 'quickbooks'],
      },
    };
    const providerCards = resolvePhilInlineCards(fromProviders);
    expect(providerCards).toHaveLength(1);
    expect(providerCards[0]?.kind).toBe('connector_stack');
    expect(hasPhilInlineCard(fromProviders)).toBe(true);

    const emptyStack: PhilMessage = {
      role: 'assistant',
      content: 'No connectors.',
      draftAction: { kind: 'platform_connector_stack', stack: [] },
    };
    expect(resolvePhilInlineCards(emptyStack)).toEqual([]);
    expect(hasPhilInlineCard(emptyStack)).toBe(false);
  });

  it('resolves board_package from draftAction', () => {
    const msg: PhilMessage = {
      role: 'assistant',
      content: 'Board package ready.',
      draftAction: {
        kind: 'board_package_prepare',
        month: { key: '2026-09', label: 'September 2026' },
        prose: 'Prepare the board packet for September 2026.',
      },
    };
    const cards = resolvePhilInlineCards(msg);
    expect(cards).toEqual([
      {
        kind: 'board_package',
        action: {
          kind: 'board_package_prepare',
          monthKey: '2026-09',
          monthLabel: 'September 2026',
          prose: 'Prepare the board packet for September 2026.',
        },
      },
    ]);
    expect(hasPhilInlineCard(msg)).toBe(true);
  });

  it('resolves staged_commit for grant_submit and single program_intake', () => {
    const grantMsg: PhilMessage = {
      role: 'assistant',
      content: 'Ready to submit.',
      draftAction: { kind: 'grant_submit', applicationId: 'app-42' },
    };
    expect(resolvePhilInlineCards(grantMsg)).toEqual([
      { kind: 'staged_commit', action: { kind: 'grant_submit', applicationId: 'app-42' } },
    ]);

    const singleProgram: PhilMessage = {
      role: 'assistant',
      content: 'Staged one program.',
      draftAction: {
        kind: 'program_intake',
        payload: { name: 'Weekend Backpack Meals' },
      },
    };
    const cards = resolvePhilInlineCards(singleProgram);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.kind).toBe('staged_commit');
  });

  it('resolves program_checklist for multi-program drafts and program-create taskActions', () => {
    const multiDraft: PhilMessage = {
      role: 'assistant',
      content: 'Staged two programs.',
      draftAction: {
        kind: 'program_intake',
        payload: { name: 'Youth Mentoring' },
        additionalDrafts: [{ payload: { name: 'Community Pantry' } }],
      },
    };
    const multiCards = resolvePhilInlineCards(multiDraft);
    expect(multiCards).toHaveLength(1);
    expect(multiCards[0]?.kind).toBe('program_checklist');
    if (multiCards[0]?.kind === 'program_checklist') {
      expect(multiCards[0].items.map((item) => item.name)).toEqual([
        'Youth Mentoring',
        'Community Pantry',
      ]);
    }

    const fromTaskAction: PhilMessage = {
      role: 'assistant',
      content: 'Create this program.',
      taskActions: [{ target: 'program-create', data: { name: 'After-School Arts' } }],
    };
    const taskCards = resolvePhilInlineCards(fromTaskAction);
    expect(taskCards).toHaveLength(1);
    expect(taskCards[0]?.kind).toBe('program_checklist');
    expect(hasPhilInlineCard(fromTaskAction)).toBe(true);
  });

  it('resolves intake_form and work_builder with work_builder taking precedence over intake_form', () => {
    const intakeOnly: PhilMessage = {
      role: 'assistant',
      content: 'Fill out the form below.',
      intakeForm: sampleIntakeForm,
    };
    expect(resolvePhilInlineCards(intakeOnly)).toEqual([{ kind: 'intake_form' }]);

    const both: PhilMessage = {
      role: 'assistant',
      content: 'Launch the builder.',
      intakeForm: sampleIntakeForm,
      workBuilder: sampleWorkBuilder,
    };
    expect(resolvePhilInlineCards(both)).toEqual([{ kind: 'work_builder' }]);
  });

  it('resolves multiple simultaneous cards in deterministic order', () => {
    const combined: PhilMessage = {
      role: 'assistant',
      content:
        'Connect here: https://mindlight.studio/dashboard?vaultConnect=signupgenius&domain=signupgenius.com&name=SignUpGenius.',
      workBuilder: sampleWorkBuilder,
    };
    const cards = resolvePhilInlineCards(combined);
    expect(cards.map((card) => card.kind)).toEqual(['work_builder', 'vault_login']);
    expect(resolvePhilInlineCard(combined)?.kind).toBe('work_builder');
  });
});
