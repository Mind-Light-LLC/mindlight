import { describe, expect, it, vi } from 'vitest';
import { fieldFromRow, readStagedEditCurrentValue } from './stagedEditCurrentValue';
import type { StagedCommitAction } from './stagedCommitAction';

type MissionEdit = Extract<StagedCommitAction, { kind: 'mission_edit' }>;

const base: Omit<MissionEdit, 'section' | 'entityId' | 'field'> = {
  kind: 'mission_edit',
  newValue: 'new',
  rationale: 'why',
  citations: [],
};

const ok = <T>(data: T) => Promise.resolve({ data, error: null });
const failed = () => Promise.resolve({ data: null, error: new Error('rls') });

function reader(overrides: Partial<Parameters<typeof readStagedEditCurrentValue>[2]> = {}) {
  return {
    getMission: vi.fn(() => ok({ id: 'm', statement: 'We help families read.' })),
    getVoiceProfile: vi.fn(() => ok({ id: 'v', tone: 'warm' })),
    listPillars: vi.fn(() =>
      ok([
        { id: 'p1', name: 'Literacy' },
        { id: 'p2', name: 'Housing' },
      ]),
    ),
    listAspirations: vi.fn(() => ok([{ id: 'a1', statement: '' }])),
    ...overrides,
  } as unknown as NonNullable<Parameters<typeof readStagedEditCurrentValue>[2]>;
}

describe('fieldFromRow', () => {
  it('reads text, numbers, booleans and lists, and treats blank or absent as null', () => {
    expect(fieldFromRow({ a: 'x' }, 'a')).toBe('x');
    expect(fieldFromRow({ a: 3 }, 'a')).toBe('3');
    expect(fieldFromRow({ a: true }, 'a')).toBe('true');
    expect(fieldFromRow({ a: ['x', 'y'] }, 'a')).toBe('x, y');
    expect(fieldFromRow({ a: '   ' }, 'a')).toBeNull();
    expect(fieldFromRow({ a: null }, 'a')).toBeNull();
    expect(fieldFromRow({}, 'a')).toBeNull();
    expect(fieldFromRow(null, 'a')).toBeNull();
    expect(fieldFromRow({ a: { nested: 1 } }, 'a')).toBeNull();
  });
});

describe('readStagedEditCurrentValue', () => {
  it('reads the mission statement for a mission edit', async () => {
    const r = reader();
    const result = await readStagedEditCurrentValue(
      'np',
      { ...base, section: 'mission', entityId: null, field: 'statement' },
      r,
    );
    expect(result).toEqual({ ok: true, value: 'We help families read.' });
    expect(r.getMission).toHaveBeenCalledWith('np');
  });

  it('finds the named pillar and the named aspiration by entityId', async () => {
    const r = reader();
    expect(
      await readStagedEditCurrentValue(
        'np',
        { ...base, section: 'pillar', entityId: 'p2', field: 'name' },
        r,
      ),
    ).toEqual({ ok: true, value: 'Housing' });
    expect(
      await readStagedEditCurrentValue(
        'np',
        { ...base, section: 'aspiration', entityId: 'a1', field: 'statement' },
        r,
      ),
    ).toEqual({ ok: true, value: null });
  });

  it('is not ok when the row is missing, the read errors, or there is no org', async () => {
    const r = reader();
    expect(
      await readStagedEditCurrentValue(
        'np',
        { ...base, section: 'pillar', entityId: 'nope', field: 'name' },
        r,
      ),
    ).toEqual({ ok: false });
    expect(
      await readStagedEditCurrentValue(
        'np',
        { ...base, section: 'mission', entityId: null, field: 'statement' },
        reader({ getMission: vi.fn(failed) } as never),
      ),
    ).toEqual({ ok: false });
    expect(
      await readStagedEditCurrentValue(
        null,
        { ...base, section: 'mission', entityId: null, field: 'statement' },
        r,
      ),
    ).toEqual({ ok: false });
  });

  it('never throws when the ledger does', async () => {
    const r = reader({ getVoiceProfile: vi.fn(() => Promise.reject(new Error('down'))) } as never);
    expect(
      await readStagedEditCurrentValue(
        'np',
        { ...base, section: 'voice_profile', entityId: null, field: 'tone' },
        r,
      ),
    ).toEqual({ ok: false });
  });
});
