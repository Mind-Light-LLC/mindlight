import { describe, expect, it } from 'vitest';
import {
  MEMORY_PREVIEW_MODULES,
  MEMORY_PREVIEW_REGISTRY,
  MEMORY_PREVIEW_SEEDS,
} from './memoryActionCardFixtures';

describe('memoryActionCardFixtures', () => {
  it('defines all nine Memory action card fixtures in canonical grid order', () => {
    expect(MEMORY_PREVIEW_MODULES).toHaveLength(9);
    expect(MEMORY_PREVIEW_SEEDS).toEqual([
      'confirm',
      'files',
      'who',
      'yearly',
      'programs',
      'team',
      'funding',
      'stories',
      'rules',
    ]);
    expect(MEMORY_PREVIEW_REGISTRY.modules.get('files')?.card.title).toBe('Files and uploads');
  });
});
