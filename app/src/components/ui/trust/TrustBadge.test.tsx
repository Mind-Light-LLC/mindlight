import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SourceAttribution, VerificationLevel } from '@/types/provenance';
import { TrustBadge, resolveLevel } from './TrustBadge';

/**
 * These tests assert behavior via `renderToStaticMarkup` so they run in any
 * Vitest environment, including `--environment node`. The repo's default jsdom
 * environment currently fails to start under a symlinked `node_modules` (an
 * `html-encoding-sniffer` ESM require bug), so the local signal comes from
 * server-rendered markup; full DOM rendering runs in CI under jsdom. Markup is
 * a faithful check here because the component is a pure function of its props
 * (no effects gate the output).
 */

/** Minimal valid attribution for tests; level is overridden per case. */
function makeAttribution(overrides: Partial<SourceAttribution> = {}): SourceAttribution {
  return {
    source: 'irs_990',
    source_ref: 'irs-990-2023-12-3456789',
    source_confidence: 'high',
    ingested_at: '2026-05-30T00:00:00.000Z',
    evidence: 'Total program expenses of 1,200,000 dollars.',
    verification_level: 'L3',
    ...overrides,
  };
}

const LABELS: Record<VerificationLevel, string> = {
  L0: 'Self-attested',
  L1: 'Document-backed',
  L2: 'Cross-source',
  L3: 'Third-party',
  L4: 'Independently evaluated',
};

describe('TrustBadge level-to-rendering mapping', () => {
  const allLevels: VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

  it.each(allLevels)('renders level %s with its code, label, and a glyph', (lvl) => {
    const html = renderToStaticMarkup(<TrustBadge level={lvl} />);
    // Level code text is always present (non-color-only signal #1).
    expect(html).toContain(lvl);
    // Word label is present by default (non-color-only signal #2).
    expect(html).toContain(LABELS[lvl]);
    // A distinct glyph (lucide svg) is rendered (non-color-only signal #3).
    expect(html).toContain('<svg');
    // data-level exposes the resolved level for styling/test hooks.
    expect(html).toContain(`data-level="${lvl}"`);
    // role and an accessible name that names the level and its meaning.
    expect(html).toContain('role="status"');
    expect(html).toContain(`Verification level ${lvl}, ${LABELS[lvl]}`);
  });

  it('derives the level from an attribution when no explicit level is given', () => {
    const html = renderToStaticMarkup(
      <TrustBadge attribution={makeAttribution({ verification_level: 'L4' })} />,
    );
    expect(html).toContain('data-level="L4"');
    expect(html).toContain('Independently evaluated');
  });

  it('prefers an explicit level over the attribution level', () => {
    const html = renderToStaticMarkup(
      <TrustBadge level="L1" attribution={makeAttribution({ verification_level: 'L4' })} />,
    );
    expect(html).toContain('data-level="L1"');
    expect(html).not.toContain('data-level="L4"');
  });
});

describe('TrustBadge L0 fail-safe', () => {
  it('renders L0 when neither level nor attribution is provided', () => {
    const html = renderToStaticMarkup(<TrustBadge />);
    expect(html).toContain('data-level="L0"');
    expect(html).toContain('Self-attested');
  });

  it('falls through to L0 when attribution has no verification_level (legacy row)', () => {
    const html = renderToStaticMarkup(
      <TrustBadge attribution={makeAttribution({ verification_level: undefined })} />,
    );
    expect(html).toContain('data-level="L0"');
  });

  it('treats an out-of-range level value as L0 (defensive boundary)', () => {
    // Simulate an untyped value crossing the boundary (e.g. from JSONB).
    const bogus = 'L9' as unknown as VerificationLevel;
    const html = renderToStaticMarkup(<TrustBadge level={bogus} />);
    expect(html).toContain('data-level="L0"');
  });

  it('L0 uses a dashed outline and transparent fill so it reads as weakest, not color-only', () => {
    const html = renderToStaticMarkup(<TrustBadge level="L0" />);
    expect(html).toContain('dashed');
    expect(html).toMatch(/background\s*:\s*transparent/);
  });
});

describe('TrustBadge accessibility and props', () => {
  it('exposes an explanatory tooltip via title and a described-by region', () => {
    const html = renderToStaticMarkup(<TrustBadge level="L3" />);
    // Native title carries the sighted hover affordance.
    expect(html).toMatch(/title="[^"]*third-party/i);
    // aria-describedby points at a rendered region carrying the same copy.
    expect(html).toMatch(/aria-describedby="trust-badge-desc-\d+"/);
    expect(html).toMatch(/id="trust-badge-desc-\d+"/);
    expect(html.toLowerCase()).toContain('third-party');
  });

  it('hides the visible word label when showLabel is false but keeps the level code', () => {
    const withLabel = renderToStaticMarkup(<TrustBadge level="L2" showLabel />);
    const noLabel = renderToStaticMarkup(<TrustBadge level="L2" showLabel={false} />);
    // The visible label renders as its own aria-hidden span; that span is gone.
    expect(withLabel).toContain('<span aria-hidden="true">Cross-source</span>');
    expect(noLabel).not.toContain('<span aria-hidden="true">Cross-source</span>');
    // Level code is still shown in both.
    expect(noLabel).toContain('>L2<');
    // The accessible name still names the level meaning (label not lost to a11y).
    expect(noLabel).toContain('Verification level L2, Cross-source');
  });

  it('honors the size prop (xs vs md font size)', () => {
    const xs = renderToStaticMarkup(<TrustBadge level="L1" size="xs" />);
    const md = renderToStaticMarkup(<TrustBadge level="L1" size="md" />);
    expect(xs).toContain('font-size:0.65rem');
    expect(md).toContain('font-size:0.8rem');
  });

  it('applies a passed className to the root', () => {
    const html = renderToStaticMarkup(<TrustBadge level="L1" className="my-badge" />);
    expect(html).toContain('class="my-badge"');
  });
});

describe('resolveLevel helper', () => {
  it('returns the explicit level when valid', () => {
    expect(resolveLevel('L2', undefined)).toBe('L2');
  });

  it('reads the attribution level when no explicit level', () => {
    expect(resolveLevel(undefined, makeAttribution({ verification_level: 'L1' }))).toBe('L1');
  });

  it('fails safe to L0 for missing and out-of-range inputs', () => {
    expect(resolveLevel(undefined, undefined)).toBe('L0');
    expect(resolveLevel(undefined, makeAttribution({ verification_level: undefined }))).toBe('L0');
    expect(resolveLevel('nope' as unknown as VerificationLevel, undefined)).toBe('L0');
  });
});
