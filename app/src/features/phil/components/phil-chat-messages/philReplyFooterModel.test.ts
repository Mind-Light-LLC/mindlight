import { describe, expect, it } from 'vitest';
import {
  PHIL_REPLY_PERMISSION_COPY,
  buildPhilReplyFooter,
  derivePhilReplyPermission,
  executedWriteNames,
  hasStagedAction,
  isHumanOnlyAction,
  replyFooterNeedsAutonomy,
  replyFooterSources,
  stagedActionNames,
} from './philReplyFooterModel';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import type { PhilV3Block } from '@/types/philV3Envelope';

const eventCitation = {
  citationId: 'event:ev-1',
  label: 'Event',
  sourceClass: 'verified_internal' as const,
  raw: { kind: 'event', eventId: 'ev-1', sourceClass: 'verified_internal' },
} as unknown as NonNullable<PhilRenderableMessage['sourceCitations']>[number];

function reply(extra: Partial<PhilRenderableMessage> = {}): PhilRenderableMessage {
  return { role: 'assistant', content: 'Saturday, Feb 20 is open.', ...extra };
}

/** A LAM receipt as `runTaskActionsLive` writes it onto the message. */
function receipt(steps: Array<{ actionKind: string; target: string; status: string }>) {
  return {
    v: 2,
    dryRun: false,
    mode: 'apply_plan',
    startedAt: '2026-12-10T10:00:00Z',
    finishedAt: '2026-12-10T10:00:01Z',
    steps: steps.map((step, stepIndex) => ({ stepIndex, ...step })),
  };
}

describe('replyFooterSources', () => {
  it('uses the envelope citations when present', () => {
    expect(replyFooterSources(reply({ sourceCitations: [eventCitation] }))).toEqual([
      eventCitation,
    ]);
  });

  it("falls back to the blocks' own citations on a reloaded typed turn", () => {
    const blocks = [
      {
        kind: 'prose',
        text: 'Last year drew 74 people.',
        citations: [{ kind: 'grant', grantId: 'g-1', sourceClass: 'verified_internal' }],
      },
    ] as unknown as PhilV3Block[];
    const sources = replyFooterSources(reply({ blocks }));
    expect(sources).toHaveLength(1);
    expect(sources[0]?.raw?.kind).toBe('grant');
  });

  it('is empty for a reply that read nothing', () => {
    expect(replyFooterSources(reply())).toEqual([]);
  });
});

describe('derivePhilReplyPermission', () => {
  it('says Suggest when nothing is staged and nothing ran', () => {
    expect(derivePhilReplyPermission(reply({ sourceCitations: [eventCitation] }), 'full')).toBe(
      'suggest',
    );
  });

  it('says Suggest for a navigation-only plan', () => {
    const msg = reply({
      taskActions: [{ actionKind: 'navigate', risk: 'read_only', target: 'events' }],
    });
    expect(hasStagedAction(msg)).toBe(false);
    expect(derivePhilReplyPermission(msg, 'full')).toBe('suggest');
  });

  it('says Approve for a staged commit waiting on draftAction', () => {
    const msg = reply({
      taskActions: [],
      draftAction: { kind: 'program_intake', action: 'program-create', payload: { name: 'X' } },
    });
    expect(hasStagedAction(msg)).toBe(true);
    expect(derivePhilReplyPermission(msg, 'ask')).toBe('approve');
  });

  it('says Approve for an unexecuted write plan', () => {
    const msg = reply({
      taskActions: [{ actionKind: 'assistant_action', risk: 'draft', target: 'event-create' }],
    });
    expect(derivePhilReplyPermission(msg, 'full')).toBe('approve');
  });

  it('says Approve for a card whose actions write', () => {
    const msg = reply({
      cards: [
        {
          kind: 'proposal',
          title: 'Create Donor Appreciation Brunch',
          actions: [{ actionKind: 'assistant_action', risk: 'draft', target: 'event-create' }],
        },
      ] as unknown as PhilRenderableMessage['cards'],
    });
    expect(derivePhilReplyPermission(msg, 'ask')).toBe('approve');
  });

  it('says Auto only when a write ran AND the autonomy level lets it run alone', () => {
    const msg = reply({
      taskActions: [{ actionKind: 'assistant_action', risk: 'draft', target: 'event-create' }],
      lamExecution: receipt([
        { actionKind: 'assistant_action', target: 'event-create', status: 'ok' },
      ]),
    });
    expect(executedWriteNames(msg)).toEqual(['event-create']);
    expect(replyFooterNeedsAutonomy(msg)).toBe(true);
    expect(derivePhilReplyPermission(msg, 'full')).toBe('auto');
    // The same write under "Ask me first" was a person's approval, never Auto.
    expect(derivePhilReplyPermission(msg, 'ask')).toBe('approve');
  });

  it('never says Auto for a high-risk write, at any level', () => {
    const msg = reply({
      lamExecution: receipt([
        { actionKind: 'assistant_action', target: 'donor-add', status: 'ok' },
      ]),
    });
    expect(derivePhilReplyPermission(msg, 'full')).toBe('approve');
  });

  it('never says Auto without a write receipt', () => {
    const blockedOnly = reply({
      lamExecution: receipt([
        { actionKind: 'assistant_action', target: 'event-create', status: 'blocked' },
        { actionKind: 'navigate', target: 'events', status: 'ok' },
      ]),
    });
    expect(executedWriteNames(blockedOnly)).toEqual([]);
    expect(derivePhilReplyPermission(blockedOnly, 'full')).toBe('suggest');
    const dryRun = reply({
      lamExecution: {
        ...receipt([{ actionKind: 'assistant_action', target: 'event-create', status: 'ok' }]),
        dryRun: true,
      },
    });
    expect(derivePhilReplyPermission(dryRun, 'full')).toBe('suggest');
  });

  it('says Human-only when the reply names an act the manifest says Phil never does', () => {
    expect(isHumanOnlyAction('create_contact')).toBe(true);
    expect(isHumanOnlyAction('event-create')).toBe(false);
    const msg = reply({ draftAction: { kind: 'create_contact' } });
    expect(stagedActionNames(msg)).toContain('create_contact');
    expect(derivePhilReplyPermission(msg, 'full')).toBe('human_only');
  });
});

describe('buildPhilReplyFooter', () => {
  it('renders nothing for a plain reply with no sources and nothing staged', () => {
    expect(buildPhilReplyFooter(reply(), 'ask')).toBeNull();
  });

  it('renders nothing for a user turn', () => {
    expect(
      buildPhilReplyFooter(
        { role: 'user', content: 'hi', sourceCitations: [eventCitation] },
        'ask',
      ),
    ).toBeNull();
  });

  it('shows the sources with Suggest when the reply only read records', () => {
    expect(buildPhilReplyFooter(reply({ sourceCitations: [eventCitation] }), 'ask')).toEqual({
      sources: [eventCitation],
      permission: 'suggest',
    });
  });

  it('shows the permission alone when an action is staged without sources', () => {
    const footer = buildPhilReplyFooter(
      reply({ draftAction: { kind: 'program_intake', action: 'program-create' } }),
      'ask',
    );
    expect(footer).toEqual({ sources: [], permission: 'approve' });
  });

  it('labels each permission with the existing autonomy words', () => {
    expect(Object.values(PHIL_REPLY_PERMISSION_COPY).map((copy) => copy.label)).toEqual([
      'Suggest',
      'Approve',
      'Auto',
      'Human-only',
    ]);
  });
});
