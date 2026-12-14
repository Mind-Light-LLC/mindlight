import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// A controllable fake TipTap editor. The hook only touches these members during
// mount and save; a real editor would drag in the whole extension stack.
vi.mock('@tiptap/react', () => {
  const editor = {
    on: () => {},
    off: () => {},
    getHTML: () => '<p>draft body</p>',
    commands: { setContent: () => {} },
    storage: { characterCount: { words: () => 2, characters: () => 10 } },
    isActive: () => false,
  };
  return { useEditor: () => editor, EditorContent: () => null };
});

vi.mock('./use-campaign-document/editorConfig', () => ({
  createCampaignEditorExtensions: () => [],
  campaignEditorProps: {},
}));

vi.mock('@api', () => ({
  campaignsApi: { update: vi.fn() },
  uploadWorkspaceFile: vi.fn(),
  api: { list: vi.fn().mockResolvedValue({ data: [] }) },
  intelligenceApi: { philV3TextTurn: vi.fn() },
}));

vi.mock('@components/ui/PromptDialog', () => ({
  usePromptDialog: () => () => Promise.resolve(null),
}));

import { useCampaignDocument } from './useCampaignDocument';
import { campaignsApi } from '@api';

const campaign = { id: 'c1', document_content: { html: '<p>x</p>' } };

beforeEach(() => {
  vi.mocked(campaignsApi.update).mockReset();
});

describe('useCampaignDocument auto-save error path', () => {
  // The P0 this pins: @api never throws, so the old code advanced lastSaved off
  // a write whose returned `error` it dropped, telling the author their work was
  // safe when the row never changed.
  it('sets saveError and does NOT advance lastSaved when the write returns an error', async () => {
    vi.mocked(campaignsApi.update).mockResolvedValue({
      data: null,
      error: { message: 'row not updated' },
    });

    const { result } = renderHook(() => useCampaignDocument(campaign, null));

    await act(async () => {
      await result.current.handleManualSave();
    });

    expect(campaignsApi.update).toHaveBeenCalledWith('c1', expect.any(Object));
    expect(result.current.saveError).toBe('Failed to save');
    expect(result.current.lastSaved).toBeNull();
  });

  it('advances lastSaved and clears saveError when the write succeeds', async () => {
    vi.mocked(campaignsApi.update).mockResolvedValue({
      data: { id: 'c1' },
      error: null,
    });

    const { result } = renderHook(() => useCampaignDocument(campaign, null));

    await act(async () => {
      await result.current.handleManualSave();
    });

    expect(result.current.saveError).toBeNull();
    expect(result.current.lastSaved).toBeInstanceOf(Date);
  });
});
