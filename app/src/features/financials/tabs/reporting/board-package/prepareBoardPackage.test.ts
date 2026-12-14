import { describe, expect, it } from 'vitest';
import { prepareBoardPackage } from './prepareBoardPackage';

describe('prepareBoardPackage', () => {
  it('is an async function for preparing board packages', () => {
    expect(typeof prepareBoardPackage).toBe('function');
  });
});
