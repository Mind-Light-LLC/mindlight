import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { parseRecipeTrace, renderVerifyLine, PhilRecipeTraceLine } from './PhilRecipeTraceLine';

afterEach(cleanup);

describe('parseRecipeTrace', () => {
  it('parses a recipe_output draftAction and fails closed otherwise', () => {
    expect(
      parseRecipeTrace({
        kind: 'recipe_output',
        slug: 'thank-you-letter',
        groundedSentences: 2,
        strippedImpactSentences: 1,
      }),
    ).toEqual({ slug: 'thank-you-letter', grounded: 2, stripped: 1 });
    expect(parseRecipeTrace({ kind: 'grant_submit', applicationId: 'a1' })).toBeNull();
    expect(parseRecipeTrace({ kind: 'recipe_output' })).toBeNull();
    expect(parseRecipeTrace(null)).toBeNull();
  });
});

describe('renderVerifyLine', () => {
  it('states the kept count and surfaces removals plainly (the trust moment)', () => {
    const line = renderVerifyLine({ slug: 's', grounded: 2, stripped: 1 });
    expect(line).toContain('kept 2 factual sentences backed by your data');
    expect(line).toContain('removed 1 sentence I could not back with your data');
  });

  it('is honest when the document asserts nothing', () => {
    const line = renderVerifyLine({ slug: 's', grounded: 0, stripped: 0 });
    expect(line).toContain('no factual claims');
    expect(line).not.toContain('removed');
  });
});

describe('PhilRecipeTraceLine', () => {
  it('renders the collapsible trace for a recipe turn and nothing otherwise', () => {
    const { rerender } = render(
      <PhilRecipeTraceLine
        draftAction={{
          kind: 'recipe_output',
          slug: 'progress-report',
          groundedSentences: 3,
          strippedImpactSentences: 0,
        }}
      />,
    );
    expect(screen.getByTestId('phil-recipe-trace')).toBeTruthy();
    expect(screen.getByText('How Phil did this')).toBeTruthy();

    rerender(<PhilRecipeTraceLine draftAction={null} />);
    expect(screen.queryByTestId('phil-recipe-trace')).toBeNull();
  });
});
