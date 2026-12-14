import { describe, it, expect } from 'vitest';

import {
  auditContrast,
  contrastRatio,
  isLarge,
  parseColor,
  resolvedBackground,
} from './contrastAudit';

/**
 * The runtime auditor is the half of DR-001 that covers UI nobody wrote by
 * hand. These tests drive it through an injected `getComputedStyle`, which is
 * the reason that parameter exists: jsdom resolves almost no cascade, so asking
 * it for real computed colours would test jsdom rather than this code.
 */

/** Build a tree and a style reader over a plain style map. */
function fixture(html: string, styles: Record<string, Partial<CSSStyleDeclaration>>) {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  const read = (el: Element) => {
    const key = el.id || el.tagName.toLowerCase();
    return {
      color: 'rgb(0, 0, 0)',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      fontSize: '16px',
      fontWeight: '400',
      visibility: 'visible',
      display: 'block',
      opacity: '1',
      ...(styles[key] ?? {}),
    } as CSSStyleDeclaration;
  };
  return { host, read };
}

describe('parseColor', () => {
  it('reads rgb and rgba, including the slash form', () => {
    expect(parseColor('rgb(20, 17, 11)')).toEqual({ rgb: [20, 17, 11], alpha: 1 });
    expect(parseColor('rgba(244, 240, 228, 0.05)')).toEqual({ rgb: [244, 240, 228], alpha: 0.05 });
    expect(parseColor('rgb(1 2 3 / 50%)')).toEqual({ rgb: [1, 2, 3], alpha: 0.5 });
  });

  it('returns null for anything else, rather than guessing', () => {
    expect(parseColor('transparent')).toBeNull();
    expect(parseColor('')).toBeNull();
  });
});

describe('resolvedBackground', () => {
  it('walks past transparent ancestors to the first opaque ground', () => {
    const { host, read } = fixture(
      '<div id="page"><div id="card"><span id="label">x</span></div></div>',
      {
        page: { backgroundColor: 'rgb(20, 17, 11)' },
        card: { backgroundColor: 'rgba(0, 0, 0, 0)' },
        label: { backgroundColor: 'rgba(0, 0, 0, 0)' },
      },
    );
    const label = host.querySelector('#label') as Element;
    expect(resolvedBackground(label, read)).toEqual([20, 17, 11]);
  });

  it('composites a translucent card over the tier behind it', () => {
    // This is the case a static test cannot do: --ml-color-surface-card is an
    // 8.6% wash, and what it resolves to depends on which tier is behind it.
    const { host, read } = fixture('<div id="page"><div id="card">x</div></div>', {
      page: { backgroundColor: 'rgb(20, 17, 11)' },
      card: { backgroundColor: 'rgba(244, 240, 228, 0.086)' },
    });
    const card = host.querySelector('#card') as Element;
    // 244*0.086 + 20*0.914 = 39.3 -> 39
    expect(resolvedBackground(card, read)).toEqual([39, 36, 30]);
  });

  it('falls back to white when nothing paints, rather than assuming dark', () => {
    const { host, read } = fixture('<div id="bare">x</div>', {});
    expect(resolvedBackground(host.querySelector('#bare') as Element, read)).toEqual([
      255, 255, 255,
    ]);
  });
});

describe('isLarge', () => {
  it('uses the WCAG thresholds, including the bold exception', () => {
    expect(isLarge({ fontSize: '24px', fontWeight: '400' } as CSSStyleDeclaration)).toBe(true);
    expect(isLarge({ fontSize: '19px', fontWeight: '700' } as CSSStyleDeclaration)).toBe(true);
    expect(isLarge({ fontSize: '19px', fontWeight: '400' } as CSSStyleDeclaration)).toBe(false);
    expect(isLarge({ fontSize: '16px', fontWeight: '900' } as CSSStyleDeclaration)).toBe(false);
  });
});

describe('auditContrast', () => {
  it('catches the exact defect that shipped: near-black ink on the evening ground', () => {
    const { host, read } = fixture('<div id="page"><h2 id="title">On the trail</h2></div>', {
      page: { backgroundColor: 'rgb(20, 17, 11)' },
      title: { color: 'rgb(26, 26, 26)', fontSize: '17px', fontWeight: '800' },
    });
    const found = auditContrast(host, { getComputedStyle: read });
    expect(found).toHaveLength(1);
    expect(found[0].sample).toBe('On the trail');
    expect(found[0].ratio).toBeLessThan(1.2);
  });

  it('catches the mirror defect: washed-out grey on warm paper', () => {
    const { host, read } = fixture('<div id="page"><span id="meta">3 active</span></div>', {
      page: { backgroundColor: 'rgb(250, 246, 234)' },
      meta: { color: 'rgb(153, 153, 153)' },
    });
    const found = auditContrast(host, { getComputedStyle: read });
    expect(found).toHaveLength(1);
    expect(found[0].ratio).toBeCloseTo(2.64, 1);
  });

  it('passes text that clears its floor', () => {
    const { host, read } = fixture('<div id="page"><p id="body">readable</p></div>', {
      page: { backgroundColor: 'rgb(20, 17, 11)' },
      body: { color: 'rgb(244, 240, 228)' },
    });
    expect(auditContrast(host, { getComputedStyle: read })).toEqual([]);
  });

  it('holds large text to 3.0 rather than 4.5', () => {
    // 3.6:1 fails as body copy and passes as a display headline.
    const styles = {
      page: { backgroundColor: 'rgb(255, 255, 255)' },
      head: { color: 'rgb(140, 140, 140)', fontSize: '32px', fontWeight: '800' },
    };
    const big = fixture('<div id="page"><h1 id="head">Heading</h1></div>', styles);
    expect(auditContrast(big.host, { getComputedStyle: big.read })).toEqual([]);

    const small = fixture('<div id="page"><h1 id="head">Heading</h1></div>', {
      ...styles,
      head: { ...styles.head, fontSize: '14px', fontWeight: '400' },
    });
    expect(auditContrast(small.host, { getComputedStyle: small.read })).toHaveLength(1);
  });

  it('reports the element that owns the text, not its wrappers', () => {
    // One defect is one finding. A wrapper inheriting a bad colour would
    // otherwise be reported alongside every child that renders it.
    const { host, read } = fixture(
      '<div id="page"><div id="wrap"><span id="inner">bad</span></div></div>',
      {
        page: { backgroundColor: 'rgb(20, 17, 11)' },
        wrap: { color: 'rgb(26, 26, 26)' },
        inner: { color: 'rgb(26, 26, 26)' },
      },
    );
    const found = auditContrast(host, { getComputedStyle: read });
    expect(found.map((f) => (f.element as HTMLElement).id)).toEqual(['inner']);
  });

  it('honours DR-001/A2: text over media is exempt', () => {
    const { host, read } = fixture(
      '<div id="page" data-media-overlay><span id="cap">over a photo</span></div>',
      {
        page: { backgroundColor: 'rgb(20, 17, 11)' },
        cap: { color: 'rgb(26, 26, 26)' },
      },
    );
    expect(auditContrast(host, { getComputedStyle: read })).toEqual([]);
  });

  it('skips hidden text, which cannot fail a contrast rule', () => {
    const { host, read } = fixture('<div id="page"><span id="gone">hidden</span></div>', {
      page: { backgroundColor: 'rgb(20, 17, 11)' },
      gone: { color: 'rgb(26, 26, 26)', visibility: 'hidden' },
    });
    expect(auditContrast(host, { getComputedStyle: read })).toEqual([]);
  });
});

describe('contrastRatio', () => {
  it('is symmetric and matches the known anchors', () => {
    expect(contrastRatio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastRatio([26, 26, 26], [20, 17, 11])).toBeCloseTo(1.08, 2);
  });
});
