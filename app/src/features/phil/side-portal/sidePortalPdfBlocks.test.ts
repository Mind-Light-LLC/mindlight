import { describe, expect, it } from 'vitest';
import { isNumericCell, parsePipeRow } from './sidePortalPdfBlocks';

describe('sidePortalPdfBlocks', () => {
  it('parses markdown pipe table cells and identifies numeric/currency values', () => {
    expect(parsePipeRow('| Pantry | $120,000 | +8.2% |')).toEqual(['Pantry', '$120,000', '+8.2%']);
    expect(isNumericCell('$84,500.00')).toBe(true);
    expect(isNumericCell('+10.9%')).toBe(true);
    expect(isNumericCell('East Bay Pantry')).toBe(false);
  });
});
