import { describe, expect, it } from 'vitest';
import {
  STENCIL_TEXT_BUDGETS,
  assertZeroBubbleOverflow,
  clampStencilText,
  compactSlotMoney,
  findBubbleOverflows,
  isOverStencilBudget,
} from './stencilLayout';

function bubble(text: string, box: { sw: number; cw: number; sh: number; ch: number }) {
  const el = document.createElement('span');
  el.setAttribute('data-stencil-bubble', '');
  el.textContent = text;
  Object.defineProperty(el, 'scrollWidth', { value: box.sw });
  Object.defineProperty(el, 'clientWidth', { value: box.cw });
  Object.defineProperty(el, 'scrollHeight', { value: box.sh });
  Object.defineProperty(el, 'clientHeight', { value: box.ch });
  return el;
}

describe('stencil token budgets', () => {
  it('declares the five horizontal budgets', () => {
    expect(STENCIL_TEXT_BUDGETS).toEqual({
      chip: 18,
      cta: 22,
      eyebrow: 32,
      rowTitle: 56,
      calloutNote: 140,
    });
  });

  it('keeps text that fits and cuts long text at a word with an ellipsis', () => {
    expect(clampStencilText('Restricted', 'chip')).toBe('Restricted');
    const org = 'Greater Sacramento Valley Community Food Security and Housing Coalition';
    const cut = clampStencilText(org, 'rowTitle');
    expect(cut.length).toBeLessThanOrEqual(56);
    expect(cut.endsWith('\u2026')).toBe(true);
    expect(cut).toBe('Greater Sacramento Valley Community Food Security and\u2026');
    expect(isOverStencilBudget(org, 'rowTitle')).toBe(true);
    expect(isOverStencilBudget('Short', 'cta')).toBe(false);
  });

  it('cuts a single unbroken token hard when there is no word boundary', () => {
    const cut = clampStencilText('Supercalifragilisticexpialidocious', 'chip');
    expect(cut).toHaveLength(18);
    expect(cut.endsWith('\u2026')).toBe(true);
  });

  it('never uses an em dash', () => {
    const cut = clampStencilText('A very long call to action label here', 'cta');
    expect(cut).not.toContain('\u2014');
  });
});

describe('compactSlotMoney', () => {
  it('compacts money in a pill and spells it out in a header', () => {
    expect(compactSlotMoney(148400, 'pill')).toBe('$148.4K');
    expect(compactSlotMoney(148400, 'header')).toBe('$148,400');
    expect(compactSlotMoney(12450000, 'pill')).toBe('$12.5M');
    expect(compactSlotMoney(12450000, 'header')).toBe('$12,450,000');
    expect(compactSlotMoney(250000, 'pill')).toBe('$250K');
    expect(compactSlotMoney(940, 'pill')).toBe('$940');
    expect(compactSlotMoney(-3200, 'pill')).toBe('-$3.2K');
    expect(compactSlotMoney(Number.NaN, 'pill')).toBe('$0');
  });
});

describe('assertZeroBubbleOverflow', () => {
  it('passes when every bubble fits within a pixel of rounding', () => {
    const root = document.createElement('div');
    root.append(
      bubble('$148.4K', { sw: 60, cw: 60, sh: 20, ch: 20 }),
      bubble('Restricted', { sw: 81, cw: 80, sh: 21, ch: 20 }),
    );
    expect(() => assertZeroBubbleOverflow(root)).not.toThrow();
  });

  it('names each bubble whose content overruns its box', () => {
    const root = document.createElement('div');
    root.append(
      bubble('$12,450,000', { sw: 96, cw: 40, sh: 20, ch: 20 }),
      bubble('Wrapped title', { sw: 80, cw: 80, sh: 44, ch: 22 }),
      bubble('Fits', { sw: 30, cw: 30, sh: 20, ch: 20 }),
    );
    expect(findBubbleOverflows(root)).toHaveLength(2);
    expect(() => assertZeroBubbleOverflow(root)).toThrow(/\$12,450,000.*\n.*Wrapped title/);
  });

  it('checks the root itself when it is a bubble', () => {
    const root = bubble('Over', { sw: 50, cw: 10, sh: 10, ch: 10 });
    expect(() => assertZeroBubbleOverflow(root)).toThrow(/Stencil bubble overflow \(1\)/);
  });
});
