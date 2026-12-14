import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serializeLiveDraftToOrgDoc } from './sidePortalArtifactDoc';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';
import {
  isRealOrgIdForPortalArtifacts,
  useSidePortalOrgArtifacts,
} from './useSidePortalOrgArtifacts';

const listMock = vi.hoisted(() => vi.fn());
const getMock = vi.hoisted(() => vi.fn());
const createMock = vi.hoisted(() => vi.fn());
const saveDocMock = vi.hoisted(() => vi.fn());
const setTitleMock = vi.hoisted(() => vi.fn());
const setLifecycleMock = vi.hoisted(() => vi.fn());
const snapshotMock = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  orgArtifactsApi: {
    list: listMock,
    get: getMock,
    create: createMock,
    saveDoc: saveDocMock,
    setTitle: setTitleMock,
    setLifecycle: setLifecycleMock,
    snapshot: snapshotMock,
  },
}));

const sampleDraft: SidePortalLiveDraftPayload = {
  id: 'grant-sec-1',
  kind: 'donor_brief',
  title: 'CDC Community Safety Narrative',
  subject: 'Project Narrative',
  initialBody: 'Harbor Trust served 412 households across Monterey County in FY25.',
  fallbackBody: 'Harbor Trust served 412 households across Monterey County in FY25.',
  prompt: 'Draft CDC safety narrative.',
  citations: ['Program Outcome #12'],
  autoStream: false,
  domainLabel: 'Grants',
  accentHex: '#7e22ce',
  eyebrowLabel: 'Grant Section',
  bodyLabel: 'Grant Narrative',
  artifactKind: 'grant-section',
};

describe('useSidePortalOrgArtifacts', () => {
  beforeEach(() => {
    listMock.mockResolvedValue({
      data: [
        {
          id: 'org-art-10',
          nonprofitId: 'np-1',
          kind: 'board-memo',
          title: 'Q3 Treasurer Memo',
          lifecycleState: 'in_review',
          visibility: 'internal',
          skillSlug: null,
          templateSlug: null,
          parentArtifactId: null,
          version: 2,
          publishedAt: null,
          createdAt: '2026-11-23T14:00:00.000Z',
          updatedAt: '2026-11-23T15:00:00.000Z',
        },
        {
          id: 'org-report-ignored',
          nonprofitId: 'np-1',
          kind: 'nonprofit_report',
          title: 'Restricted Financial Report',
          lifecycleState: 'draft',
          visibility: 'internal',
          skillSlug: null,
          templateSlug: null,
          parentArtifactId: null,
          version: 1,
          publishedAt: null,
          createdAt: null,
          updatedAt: null,
        },
      ],
      error: null,
    });
    createMock.mockResolvedValue({
      data: {
        id: 'org-art-created-1',
        nonprofitId: 'np-1',
        kind: 'grant-section',
        title: sampleDraft.title,
        lifecycleState: 'draft',
        visibility: 'internal',
        skillSlug: null,
        templateSlug: null,
        parentArtifactId: null,
        version: 1,
        publishedAt: null,
        createdAt: '2026-11-23T16:00:00.000Z',
        updatedAt: '2026-11-23T16:00:00.000Z',
        doc: serializeLiveDraftToOrgDoc(sampleDraft),
      },
      error: null,
    });
    saveDocMock.mockResolvedValue({ ok: true, error: null });
    setTitleMock.mockResolvedValue({ ok: true, error: null });
    setLifecycleMock.mockResolvedValue({ ok: true, error: null });
    snapshotMock.mockResolvedValue({ version: 1, error: null });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('skips orgArtifactsApi calls for empty or unclaimed-user-dashboard nonprofit ids', () => {
    expect(isRealOrgIdForPortalArtifacts('')).toBe(false);
    expect(isRealOrgIdForPortalArtifacts('unclaimed-user-dashboard')).toBe(false);
    expect(isRealOrgIdForPortalArtifacts('np-1')).toBe(true);

    const { result } = renderHook(() =>
      useSidePortalOrgArtifacts({ nonprofitId: 'unclaimed-user-dashboard' }),
    );
    expect(listMock).not.toHaveBeenCalled();
    expect(result.current.sharedArtifactItems).toEqual([]);
  });

  it('hydrates shared org artifacts (excluding nonprofit_report), creates and debounced-saves edits, advances lifecycle, and saves checkpoints', async () => {
    const onPatchDraftMeta = vi.fn();
    const { result } = renderHook(() =>
      useSidePortalOrgArtifacts({
        nonprofitId: 'np-1',
        activeDraft: sampleDraft,
        onPatchDraftMeta,
        debounceMs: 20,
      }),
    );

    await waitFor(() => {
      expect(listMock).toHaveBeenCalledWith('np-1', undefined, 40);
      expect(result.current.sharedArtifactItems).toHaveLength(1);
    });
    expect(result.current.sharedArtifactItems[0]).toMatchObject({
      orgArtifactId: 'org-art-10',
      title: 'Q3 Treasurer Memo',
      domainLabel: 'Finances',
    });

    // Create on initial draft registration
    act(() => {
      result.current.persistCreatedDraft(sampleDraft);
    });
    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          kind: 'grant-section',
          title: 'CDC Community Safety Narrative',
        }),
      );
    });
    expect(onPatchDraftMeta).toHaveBeenCalledWith(
      'grant-sec-1',
      expect.objectContaining({
        orgArtifactId: 'org-art-created-1',
        version: 1,
        lifecycleState: 'draft',
      }),
    );

    // Debounced saveDoc on edit
    act(() => {
      result.current.scheduleDraftSave({
        ...sampleDraft,
        orgArtifactId: 'org-art-created-1',
        initialBody: 'Updated household count: 418 verified.',
      });
    });
    await waitFor(() => {
      expect(saveDocMock).toHaveBeenCalledWith(
        'org-art-created-1',
        expect.objectContaining({ type: 'doc' }),
      );
    });

    // Advance lifecycle
    await act(async () => {
      await result.current.onAdvanceLifecycle('in_review', {
        ...sampleDraft,
        orgArtifactId: 'org-art-created-1',
      });
    });
    expect(setLifecycleMock).toHaveBeenCalledWith('org-art-created-1', 'in_review');

    // Save checkpoint bumps version v1 -> v2
    let nextVer = 1;
    await act(async () => {
      nextVer = await result.current.onSaveCheckpoint('checkpoint', {
        ...sampleDraft,
        orgArtifactId: 'org-art-created-1',
        version: 1,
      });
    });
    expect(snapshotMock).toHaveBeenCalledWith('org-art-created-1', 'checkpoint');
    expect(nextVer).toBe(2);
    expect(onPatchDraftMeta).toHaveBeenCalledWith('grant-sec-1', { version: 2 });

    // Hydrate full shared doc on open
    getMock.mockResolvedValueOnce({
      data: {
        id: 'org-art-10',
        nonprofitId: 'np-1',
        kind: 'board-memo',
        title: 'Q3 Treasurer Memo',
        lifecycleState: 'approved',
        visibility: 'internal',
        skillSlug: null,
        templateSlug: null,
        parentArtifactId: null,
        version: 2,
        publishedAt: null,
        createdAt: null,
        updatedAt: null,
        doc: serializeLiveDraftToOrgDoc({
          ...sampleDraft,
          id: 'fin-q3',
          title: 'Q3 Treasurer Memo',
          artifactKind: 'board-memo',
        }),
      },
      error: null,
    });

    let hydrated: Awaited<ReturnType<typeof result.current.hydrateSharedArtifact>> = null;
    await act(async () => {
      hydrated = await result.current.hydrateSharedArtifact('org-art-10');
    });
    expect(hydrated).toMatchObject({
      orgArtifactId: 'org-art-10',
      version: 2,
      lifecycleState: 'approved',
      citationSeal: 'verified',
    });
  });
});
