import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { FileText } from 'lucide-react';
import type { ComponentType } from 'react';
import { ToneProvider } from './tone';
import { DonorsArt, FinancesArt, GrantsArt, ProgramsArt } from './workspaceArt';
import type { ArtProps } from './artTypes';

const ARTS: Array<[string, ComponentType<ArtProps>]> = [
  ['Grants', GrantsArt],
  ['Donors', DonorsArt],
  ['Programs', ProgramsArt],
  ['Finances', FinancesArt],
];

const renderArt = (label: string, Art: ComponentType<ArtProps>) =>
  render(
    <ToneProvider value={{ accent: '#8fb8ff', glow: 'rgba(143,184,255,0.16)', still: true }}>
      <Art label={label} icon={FileText} />
    </ToneProvider>,
  );

describe('workspace preview wireframes', () => {
  it.each(ARTS)('%s draws its own label and a status chip', (label, Art) => {
    const { container } = renderArt(label, Art);
    expect(container.textContent).toContain(label);
    expect(container.textContent?.length ?? 0).toBeGreaterThan(label.length);
  });

  // The nav sits in front of people deciding whether to trust the product:
  // a sketch that shows a figure would read as someone's real numbers.
  it.each(ARTS)('%s shows no figures, only shapes and words', (label, Art) => {
    const { container } = renderArt(label, Art);
    expect(container.textContent).not.toMatch(/\d/);
  });
});
