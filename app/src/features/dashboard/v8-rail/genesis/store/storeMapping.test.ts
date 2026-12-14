import { describe, expect, it } from 'vitest';
import type { WorkspacePack } from './packModel';
import { field, list } from './packBuilders';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_AVAILABLE_RECORD_SETS,
  STORE_BOARD_SELECTED_ID,
} from './storePackFixtures';
import { proposeListMapping } from './storeMapping';

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;

describe('proposeListMapping', () => {
  it('maps Tutoring lists to People, Programs, and New list for board record sets', () => {
    const result = proposeListMapping(tutoringPack, STORE_BOARD_AVAILABLE_RECORD_SETS);
    expect(result).toEqual([
      { listKey: 'students', target: { kind: 'existing', recordSet: 'people' } },
      { listKey: 'sessions', target: { kind: 'existing', recordSet: 'programs' } },
      { listKey: 'tutors', target: { kind: 'new' } },
    ]);
  });

  it('maps all lists to new when no record sets are available', () => {
    const result = proposeListMapping(tutoringPack, []);
    expect(result.every((item) => item.target.kind === 'new')).toBe(true);
  });

  it('maps only the first list when two lists suggest the same record set', () => {
    const duplicatePack: WorkspacePack = {
      id: 'dup-pack',
      name: 'Duplicate test',
      blurb: 'Test',
      iconId: 'cases',
      colorId: 'cases',
      origin: { kind: 'mind_light' },
      review: null,
      cards: [],
      lists: [
        list('first', 'First', 'people', [field('name', 'Name')]),
        list('second', 'Second', 'people', [field('name', 'Name')]),
        list('third', 'Third', null, [field('name', 'Name')]),
      ],
    };

    expect(proposeListMapping(duplicatePack, ['people'])).toEqual([
      { listKey: 'first', target: { kind: 'existing', recordSet: 'people' } },
      { listKey: 'second', target: { kind: 'new' } },
      { listKey: 'third', target: { kind: 'new' } },
    ]);
  });
});
