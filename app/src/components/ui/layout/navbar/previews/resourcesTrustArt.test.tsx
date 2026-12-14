import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { FileText } from 'lucide-react';
import type { ComponentType } from 'react';
import { ToneProvider } from './tone';
import { AboutArt, BlogArt, BrandKitArt, ChangelogArt, GuideArt, SupportArt } from './resourcesArt';
import { PrivacyArt, SecurityArt, WhyTrustArt } from './trustArt';
import type { ArtProps } from './artTypes';

const ARTS: Array<[string, ComponentType<ArtProps>]> = [
  ['Guide', GuideArt],
  ['Blog', BlogArt],
  ['Changelog', ChangelogArt],
  ['Support', SupportArt],
  ['About', AboutArt],
  ['Brand Kit', BrandKitArt],
  ['Why Trust Us', WhyTrustArt],
  ['Privacy', PrivacyArt],
  ['Security', SecurityArt],
];

const renderArt = (label: string, Art: ComponentType<ArtProps>) =>
  render(
    <ToneProvider value={{ accent: '#8fb8ff', glow: 'rgba(143,184,255,0.16)', still: true }}>
      <Art label={label} icon={FileText} />
    </ToneProvider>,
  );

describe('Resources and Trust preview wireframes', () => {
  it.each(ARTS)('%s draws its own label and shows no figures', (label, Art) => {
    const { container } = renderArt(label, Art);
    expect(container.textContent).toContain(label);
    expect(container.textContent).not.toMatch(/\d/);
  });

  // The Security sketch repeats securityClaims.ts, which says no independent
  // audit has been done. The preview must not drop that.
  it('keeps the not-yet line on Security', () => {
    const { container } = renderArt('Security', SecurityArt);
    expect(container.textContent).toMatch(/Not yet/i);
    expect(container.textContent).toMatch(/Independent audit/);
  });
});
