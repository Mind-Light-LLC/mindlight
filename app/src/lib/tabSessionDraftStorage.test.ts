import { describe, expect, it } from 'vitest';
import {
  clearTabSessionDraft,
  readTabSessionDraft,
  writeTabSessionDraft,
} from './tabSessionDraftStorage';

describe('tabSessionDraftStorage', () => {
  it('round-trips payload for a kind', () => {
    const key = 'test_draft_key_phil';
    clearTabSessionDraft(key);
    const ok = writeTabSessionDraft(key, 'phil', { hello: 1 });
    expect(ok).toBe(true);
    const read = readTabSessionDraft<{ hello: number }>(key, 'phil');
    expect(read).toEqual({ hello: 1 });
    clearTabSessionDraft(key);
  });

  it('returns null for wrong kind', () => {
    const key = 'test_draft_key_kind_mismatch';
    clearTabSessionDraft(key);
    writeTabSessionDraft(key, 'a', { x: true });
    expect(readTabSessionDraft(key, 'b')).toBeNull();
    clearTabSessionDraft(key);
  });
});
