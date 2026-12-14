import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  roomsForStakeholder,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  verificationPublicApi,
  type BilateralArtifactSnapshot,
  type StakeholderCardDefinition,
  type StakeholderCustomWorkspace,
  type StakeholderStoreRow,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { BOARD_CARD_ACTIONS } from './boardCardActions';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';

const EM_DASH = '\u2014';

function findBoardCard(cardKey: string): StakeholderCardDefinition {
  const rooms = roomsForStakeholder('board').filter((r) => r.key !== 'settings');
  for (const room of rooms) {
    const found = room.cards.find((c) => c.key === cardKey);
    if (found) return found;
  }
  throw new Error(`Board card not found: ${cardKey}`);
}

function makeCtx(
  card: StakeholderCardDefinition,
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'board',
    principalId: 'board-prin-1',
    workspaceScopeId: 'board-prin-1:preview:board',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data: deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE),
    formValues: {},
    latestRecordUpdatedAtIso: '2026-12-14T18:00:00.000Z',
    ...overrides,
  };
}

describe('BOARD_CARD_ACTIONS (Wave 3 Board & Fiduciary Governors)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers explicit zero-PII domain specs for all 21 Board cards across all 6 rooms without fallback', async () => {
    const rooms = roomsForStakeholder('board').filter((r) => r.key !== 'settings');
    expect(rooms).toHaveLength(6);
    expect(BOARD_CARD_ACTIONS).toHaveLength(21);

    const seenKeys = new Set<string>();
    for (const room of rooms) {
      for (const card of room.cards) {
        seenKeys.add(card.key);
        const resolved = resolveActionsForCard('board', card);
        expect(resolved.length).toBeGreaterThan(0);
        const spec = resolved[0];
        expect(spec.id.startsWith('record-entry-')).toBe(false);
        expect(BOARD_CARD_ACTIONS.some((s) => s.id === spec.id)).toBe(true);
        expect(spec.disciplines).toEqual(['board']);

        const ctx = makeCtx(card);
        const label = spec.buttonLabel(ctx);
        expect(label.length).toBeGreaterThan(3);
        expect(label).not.toContain(EM_DASH);

        const envelope = spec.buildEnvelope(ctx);
        expect(envelope.title.length).toBeGreaterThan(3);
        expect(envelope.subtitle).toContain('zero client PII');
        expect(envelope.title).not.toContain(EM_DASH);
        expect(envelope.subtitle).not.toContain(EM_DASH);

        const result = await spec.execute(ctx);
        expect(result.ok).toBe(true);
        expect(result.summary.length).toBeGreaterThan(5);
        expect(result.summary).not.toContain(EM_DASH);
        expect(result.appendedRow?.status).toBe('Verified');
      }
    }
    expect(seenKeys.size).toBe(21);
  });

  it('dispatches live bilateral Board mutations with zero-PII ASTs and server-backed undo', async () => {
    const freezeSpy = vi
      .spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot')
      .mockResolvedValue({
        data: { id: 'snap-board-1' } as BilateralArtifactSnapshot,
        error: null,
      });
    const revokeSpy = vi.spyOn(clearinghouseApi, 'revokeBilateralSnapshot').mockResolvedValue({
      data: { id: 'snap-board-1' } as BilateralArtifactSnapshot,
      error: null,
    });
    const inviteSpy = vi
      .spyOn(stakeholderPrincipalsApi, 'issueStakeholderInviteLink')
      .mockResolvedValue({ data: { id: 'inv-1' } as never, error: null });
    const einSpy = vi
      .spyOn(verificationPublicApi, 'listActiveAttestationsByEinNorm')
      .mockResolvedValue({ data: [], error: null });
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      { id: 'ws-board-1' } as StakeholderCustomWorkspace,
    ]);
    vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-board-1',
    } as StakeholderStoreRow);
    const archiveRowSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveStoreRow')
      .mockResolvedValue(undefined);
    vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockResolvedValue({
      id: 'ws-board-new',
    } as StakeholderCustomWorkspace);
    const archiveWsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveCustomWorkspace')
      .mockResolvedValue(undefined);

    const runLive = async (key: string) => {
      const card = findBoardCard(key);
      const spec = resolveActionsForCard('board', card)[0];
      return spec.execute(makeCtx(card, { workspaceScopeId: 'board-prin-1' }));
    };

    const form990 = await runLive('review-form-ratios');
    expect(form990.ok).toBe(true);
    expect(freezeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        issuerPrincipalId: 'board-prin-1',
        artifactKind: 'board_packet',
        canonicalDocumentAst: expect.objectContaining({
          zeroClientPii: true,
          summaryTierOnly: true,
        }),
      }),
    );
    expect((await form990.undo?.())?.ok).toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith('snap-board-1');

    const coi = await runLive('board-conflict-disclosures');
    expect(coi.ok).toBe(true);
    expect((await coi.undo?.())?.ok).toBe(true);

    const resVote = await runLive('board-approvals');
    expect(resVote.ok).toBe(true);

    const quorum = await runLive('board-quorum-tracker');
    expect(quorum.ok).toBe(true);
    expect(quorum.createdStoreRowId).toBe('row-board-1');
    expect((await quorum.undo?.())?.ok).toBe(true);
    expect(archiveRowSpy).toHaveBeenCalledWith('row-board-1', 'board-prin-1');

    const ab488 = await runLive('board-ab488-standing');
    expect(ab488.ok).toBe(true);
    expect(einSpy).toHaveBeenCalledWith('943210987');

    const invite = await runLive('connections');
    expect(invite.ok).toBe(true);
    expect(inviteSpy).toHaveBeenCalledOnce();

    const customWs = await runLive('custom-workspaces');
    expect(customWs.ok).toBe(true);
    expect((await customWs.undo?.())?.ok).toBe(true);
    expect(archiveWsSpy).toHaveBeenCalledWith('ws-board-new', 'board-prin-1');
  });

  it('fails closed on live Board scopes when principalId is missing or an API returns an error', async () => {
    const freezeSpy = vi
      .spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot')
      .mockResolvedValue({ data: null, error: new Error('Board fiduciary write denied') });

    const card = findBoardCard('board-approvals');
    const spec = resolveActionsForCard('board', card)[0];

    const missing = await spec.execute(
      makeCtx(card, { workspaceScopeId: 'board-prin-1', principalId: null }),
    );
    expect(missing.ok).toBe(false);
    expect(missing.summary).toBe('');
    expect(missing.errorMessage).toContain('Board principal ID');
    expect(freezeSpy).not.toHaveBeenCalled();

    const denied = await spec.execute(
      makeCtx(card, { workspaceScopeId: 'board-prin-1', principalId: 'board-prin-1' }),
    );
    expect(denied.ok).toBe(false);
    expect(denied.summary).toBe('');
    expect(denied.errorMessage).toBe('Board fiduciary write denied');
  });
});
