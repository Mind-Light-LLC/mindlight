import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The scheduler's day cards and time chips are `glassBtn` buttons, and the chosen one
 * also carries `activeChoice`. This reads MindLightScheduler.module.css and resolves
 * it the way the cascade does (specificity first, then source order), so a rule that
 * outranks the chosen style under the pointer or from the keyboard fails here instead
 * of in a screenshot review.
 */

type State = 'hover' | 'focus-visible' | 'disabled';

interface Rule {
  selectors: string[];
  declarations: Map<string, string>;
  order: number;
}

interface Target {
  classes: string[];
  states: State[];
}

const CSS = readFileSync(path.join(__dirname, 'MindLightScheduler.module.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** `property: value` pairs, split on semicolons outside parentheses. */
function declarationsOf(body: string): Map<string, string> {
  const out = new Map<string, string>();
  let depth = 0;
  let start = 0;
  for (let at = 0; at <= body.length; at += 1) {
    const ch = body[at];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (at === body.length || (ch === ';' && depth === 0)) {
      const declaration = body.slice(start, at);
      start = at + 1;
      const colon = declaration.indexOf(':');
      if (colon > 0) {
        out.set(
          declaration.slice(0, colon).trim(),
          declaration
            .slice(colon + 1)
            .replace(/\s+/g, ' ')
            .trim(),
        );
      }
    }
  }
  return out;
}

/** Top-level rules in source order, with the bodies of @media blocks kept apart. */
function parse(css: string): { rules: Rule[]; atBlocks: string[] } {
  const rules: Rule[] = [];
  const atBlocks: string[] = [];
  let at = 0;
  while (at < css.length) {
    const open = css.indexOf('{', at);
    if (open < 0) break;
    let depth = 1;
    let close = open + 1;
    for (; depth > 0 && close < css.length; close += 1) {
      if (css[close] === '{') depth += 1;
      else if (css[close] === '}') depth -= 1;
    }
    const head = css.slice(at, open).trim();
    const body = css.slice(open + 1, close - 1);
    if (head.startsWith('@')) atBlocks.push(body);
    else {
      rules.push({
        selectors: head.split(',').map((s) => s.trim()),
        declarations: declarationsOf(body),
        order: rules.length,
      });
    }
    at = close;
  }
  return { rules, atBlocks };
}

const { rules: RULES, atBlocks: AT_BLOCKS } = parse(CSS);

/**
 * The specificity `selector` has on `target`, or null when it does not style that
 * button itself: a descendant rule, another class, or syntax this reader skips.
 */
function specificity(selector: string, target: Target): number | null {
  const parts = selector.match(/\.[\w-]+|:not\(:[\w-]+\)|:[\w-]+/g) ?? [];
  if (parts.join('') !== selector) return null;
  for (const part of parts) {
    if (part.startsWith('.')) {
      if (!target.classes.includes(part.slice(1))) return null;
    } else if (part.startsWith(':not(')) {
      if (target.states.includes(part.slice(6, -1) as State)) return null;
    } else if (!target.states.includes(part.slice(1) as State)) return null;
  }
  return parts.length;
}

/** The value of `property` that wins on `target`. */
function resolve(target: Target, property: string): string | undefined {
  let best: { weight: number; order: number; value: string } | undefined;
  for (const rule of RULES) {
    const value = rule.declarations.get(property);
    if (value === undefined) continue;
    for (const selector of rule.selectors) {
      const weight = specificity(selector, target);
      if (weight === null) continue;
      if (!best || weight > best.weight || (weight === best.weight && rule.order >= best.order)) {
        best = { weight, order: rule.order, value };
      }
    }
  }
  return best?.value;
}

const KINDS = ['dayCard', 'slotChip'] as const;
const PAINT = ['background', 'border-color', 'color', 'box-shadow'] as const;
const chosen = (kind: string, ...states: State[]): Target => ({
  classes: ['glassBtn', kind, 'activeChoice'],
  states,
});
const unchosen = (kind: string, ...states: State[]): Target => ({
  classes: ['glassBtn', kind],
  states,
});

describe.each(KINDS)('a chosen %s', (kind) => {
  it('keeps its gold fill, border and words while the pointer rests on it', () => {
    for (const property of PAINT) {
      expect(resolve(chosen(kind, 'hover'), property), property).toBe(
        resolve(chosen(kind), property),
      );
    }
    expect(resolve(chosen(kind, 'hover'), 'background')).toBe('var(--mls-active-fill)');
  });

  it('still lifts under the pointer, like every other button', () => {
    expect(resolve(chosen(kind, 'hover'), 'transform')).toBe('translateY(-1px)');
  });

  it('shows the gold focus ring from the keyboard, with or without the pointer', () => {
    for (const states of [['focus-visible'], ['focus-visible', 'hover']] as State[][]) {
      expect(resolve(chosen(kind, ...states), 'outline')).toBe('2px solid var(--mls-gold)');
      expect(resolve(chosen(kind, ...states), 'outline-offset')).toBe('2px');
    }
  });

  it('is at least 44px tall', () => {
    expect(Number.parseFloat(resolve(chosen(kind), 'min-height') ?? '0')).toBeGreaterThanOrEqual(
      44,
    );
  });
});

describe.each(KINDS)('an unchosen %s', (kind) => {
  it('still lights up under the pointer', () => {
    expect(resolve(unchosen(kind), 'background')).toBe('var(--mls-glass-fill)');
    expect(resolve(unchosen(kind, 'hover'), 'background')).toBe('var(--mls-glass-hover)');
  });
});

describe('what this reader leaves out', () => {
  it('finds no day or time button styled inside a media query', () => {
    expect(AT_BLOCKS.length).toBeGreaterThan(0);
    for (const block of AT_BLOCKS)
      expect(block).not.toMatch(/glassBtn|activeChoice|dayCard|slotChip/);
  });
});
