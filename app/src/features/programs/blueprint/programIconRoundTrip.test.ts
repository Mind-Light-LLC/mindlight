import { describe, expect, it } from 'vitest';
import {
  PROGRAM_DRAFT_CONTRACT as CONTRACT,
  toCreateData,
  toUpdateData,
} from './programDraftContract';
import { programRecordToDraft } from './programRecordToDraft';

/**
 * The glyph has no column of its own, so it rides inside `workspace_config`.
 * These pin the whole loop: a picked glyph survives the create payload, comes
 * back out of a saved record, and is not dropped by an edit that never touched
 * it.
 */
function draftWith(overrides: Record<string, unknown> = {}) {
  const result = CONTRACT.validate({ ...CONTRACT.empty(), name: 'Pantry', ...overrides });
  if (!('draft' in result)) throw new Error(`expected valid: ${JSON.stringify(result)}`);
  return result.draft;
}

describe('program icon persistence', () => {
  it('defaults to no override, which means follow the type', () => {
    expect(CONTRACT.empty().iconId).toBeNull();
    expect((toCreateData(draftWith()).workspace_config as Record<string, unknown>).icon).toBeNull();
  });

  it('carries a picked glyph into the create payload', () => {
    const data = toCreateData(draftWith({ iconId: 'animals' }));
    expect((data.workspace_config as Record<string, unknown>).icon).toBe('animals');
  });

  it('reads the glyph back off a saved record', () => {
    const draft = programRecordToDraft({
      name: 'Pantry',
      workspace_config: { icon: 'legal', creation_context: { drivers: [] } },
    });
    expect(draft.iconId).toBe('legal');
  });

  it('round-trips a record through the draft without losing the glyph', () => {
    const draft = programRecordToDraft({
      id: 'p1',
      name: 'Pantry',
      workspace_config: { icon: 'disaster' },
    });
    const data = toUpdateData(draft);
    expect((data.workspace_config as Record<string, unknown>).icon).toBe('disaster');
  });

  it('keeps the rest of workspace_config intact when writing the glyph', () => {
    const draft = programRecordToDraft({
      name: 'Pantry',
      workspace_config: { icon: 'water', created_from_template: 'clean-water', surfaces: ['a'] },
    });
    const config = toUpdateData(draft).workspace_config as Record<string, unknown>;
    expect(config.icon).toBe('water');
    expect(config.created_from_template).toBe('clean-water');
    expect(config.surfaces).toEqual(['a']);
  });
});
