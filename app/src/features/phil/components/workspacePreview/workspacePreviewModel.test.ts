import { describe, expect, it } from 'vitest';
import {
  audienceLabel,
  buildEditedDraft,
  cleanTitle,
  createPermission,
  CREATE_RULE_TEXT,
  editedFieldNames,
  initialEdits,
  isWorkspacePreviewCard,
  moveCard,
  READ_ONLY_TEXT,
  readWorkspacePreview,
  removeCard,
  resolutionNoteFor,
} from './workspacePreviewModel';
import {
  ASKER_ID,
  OTHER_ID,
  PANTRY_ACTION,
  PANTRY_CARDS,
  pantryCard,
} from './workspacePreviewFixture';

describe('readWorkspacePreview', () => {
  it('reads the projected preview: cards, sources, access, run by, later', () => {
    const model = readWorkspacePreview(pantryCard());
    expect(model).not.toBeNull();
    if (!model) return;
    expect(model.title).toBe('Food Pantry');
    expect(model.purpose).toMatch(/Households served/);
    expect(model.cards.map((c) => [c.title, c.ready])).toEqual([
      ['Households this week', true],
      ['Running low', true],
      ['Pantry stock', true],
      ['Client satisfaction survey', false],
    ]);
    expect(model.cards[0]?.sourceLabel).toBe('Starter card');
    expect(model.cards[2]?.sourceLabel).toBe('Pantry inventory');
    expect(model.cards[2]?.face).toBe('Figure');
    expect(model.cards[3]?.sourceLabel).toBe('No data source yet');
    expect(model.cards[3]?.reason).toBe('No data source for this card yet.');
    expect(model.sources).toEqual(['Pantry sign-in sheet (Google Sheets)', 'Programs']);
    expect(model.audience).toBe('team');
    expect(model.coordinatorName).toBe('Jordan Reyes');
    expect(model.requesterUserId).toBe(ASKER_ID);
    expect(model.deferred).toEqual(['Import the volunteer sign-up sheet']);
    expect(model.action).toBe(PANTRY_ACTION);
  });

  it('is null for another kind, no staged action, two staged actions or no data', () => {
    expect(isWorkspacePreviewCard(pantryCard({ kind: 'form' }))).toBe(false);
    expect(readWorkspacePreview(pantryCard({ kind: 'form' }))).toBeNull();
    expect(readWorkspacePreview(pantryCard({ actions: [] }))).toBeNull();
    expect(
      readWorkspacePreview(pantryCard({ actions: [PANTRY_ACTION, PANTRY_ACTION] })),
    ).toBeNull();
    expect(readWorkspacePreview(pantryCard({ data: undefined }))).toBeNull();
    expect(readWorkspacePreview(pantryCard({ title: '  ', data: { cards: [] } }))).toBeNull();
  });

  it('falls back to safe defaults for an unknown audience and a missing notice', () => {
    const model = readWorkspacePreview(
      pantryCard({
        data: { cards: [null, { title: '' }, ...PANTRY_CARDS], access: { audience: 'world' } },
      }),
    );
    expect(model?.audience).toBe('team');
    expect(model?.cards).toHaveLength(4);
    expect(model?.notice).toMatch(/Nothing is created/);
    expect(model?.coordinatorName).toBeNull();
    expect(model?.requesterUserId).toBeNull();
  });
});

describe('edits', () => {
  const model = readWorkspacePreview(pantryCard());
  if (!model) throw new Error('fixture must read');

  it('moves a card up or down and ignores a move off the ends', () => {
    const [a, b] = model.cards;
    if (!a || !b) throw new Error('fixture cards');
    expect(moveCard(model.cards, b.key, -1)[0]).toBe(b);
    expect(moveCard(model.cards, a.key, 1)[1]).toBe(a);
    expect(moveCard(model.cards, a.key, -1)).toBe(model.cards);
    expect(moveCard(model.cards, 'nope', 1)).toBe(model.cards);
  });

  it('records what changed in plain words', () => {
    const edits = initialEdits(model);
    expect(editedFieldNames(model, edits)).toEqual([]);
    expect(resolutionNoteFor([])).toBe('Created from the chat preview as shown.');
    const changed = {
      title: 'Pantry ',
      cards: removeCard(model.cards, model.cards[3]?.key ?? ''),
      audience: 'admins' as const,
    };
    const names = editedFieldNames(model, changed);
    expect(names).toEqual(['name', 'cards', 'who sees it']);
    expect(resolutionNoteFor(names)).toBe(
      'Created from the chat preview. Changed before creating: name, cards, who sees it.',
    );
  });

  it('sends the server rows back in the edited order with the cleaned name', () => {
    const edits = initialEdits(model);
    const reordered = moveCard(edits.cards, edits.cards[1]?.key ?? '', -1);
    const draft = buildEditedDraft({
      ...edits,
      title: ` Pantry ${String.fromCharCode(0x2014)} Saturdays `,
      cards: reordered,
    });
    expect(draft.title).toBe('Pantry - Saturdays');
    expect(draft.audience).toBe('team');
    expect(draft.cards).toEqual([
      PANTRY_CARDS[1],
      PANTRY_CARDS[0],
      PANTRY_CARDS[2],
      PANTRY_CARDS[3],
    ]);
  });

  it('bounds a typed name', () => {
    expect(cleanTitle('a'.repeat(200))).toHaveLength(80);
    expect(cleanTitle('  Food   Pantry ')).toBe('Food Pantry');
  });
});

describe('audienceLabel', () => {
  it('names who sees each page audience', () => {
    expect(audienceLabel('team', null)).toBe('Everyone on the team');
    expect(audienceLabel('admins', 'Jordan Reyes')).toBe('Admins only');
    expect(audienceLabel('coordinators', 'Jordan Reyes')).toBe('Admins and Jordan Reyes');
    expect(audienceLabel('coordinators', null)).toBe('Admins and the person who runs it');
  });
});

describe('createPermission (decision #12 default)', () => {
  const base = { requesterUserId: ASKER_ID, allowApply: true };
  it('lets the person who asked press Create', () => {
    expect(createPermission({ ...base, userId: ASKER_ID, isAdmin: false })).toEqual({
      allowed: true,
      reason: null,
    });
  });
  it('lets an admin press Create', () => {
    expect(createPermission({ ...base, userId: OTHER_ID, isAdmin: true }).allowed).toBe(true);
  });
  it('disables it for everyone else, with the reason', () => {
    expect(createPermission({ ...base, userId: OTHER_ID, isAdmin: false })).toEqual({
      allowed: false,
      reason: CREATE_RULE_TEXT,
    });
    expect(
      createPermission({ requesterUserId: null, allowApply: true, userId: null, isAdmin: false })
        .allowed,
    ).toBe(false);
  });
  it('disables it in a read-only thread, even for the asker', () => {
    expect(
      createPermission({ ...base, allowApply: false, userId: ASKER_ID, isAdmin: true }),
    ).toEqual({ allowed: false, reason: READ_ONLY_TEXT });
  });
});
