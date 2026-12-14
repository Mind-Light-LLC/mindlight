/**
 * RUNTIME CONTRAST AUDIT — the half that survives generative UI.
 *
 * `themeContract.contrast.test.ts` proves every TOKEN pair is safe, which makes
 * a component composed from tokens safe by construction. It cannot see two
 * things:
 *
 *   1. a component that invents a literal instead of reading a token
 *   2. UI that did not exist when the test ran — a Phil-composed surface, a
 *      view descriptor rendered from data, anything an agent generated
 *
 * Both are the same blind spot: the static test knows the palette, not the page.
 * This walks what actually rendered and measures each text node against the
 * ground it actually landed on, so a surface nobody wrote by hand is still held
 * to DR-001.
 *
 * PURE ON PURPOSE. `auditContrast` takes a root element and returns findings.
 * It reads no globals, logs nothing, and decides nothing about severity, so the
 * same function serves the dev overlay, a test, and a headless sweep. The
 * reporting half is `reportContrastAudit`, kept separate for that reason.
 *
 * Enforces DR-001 in config/design/design-constitution.json.
 */

export interface ContrastFinding {
  /** The element whose text fails. */
  element: Element;
  /** A short path, for a console message a human can act on. */
  path: string;
  /** The rendered text, trimmed, for identifying it on screen. */
  sample: string;
  foreground: string;
  background: string;
  ratio: number;
  /** The floor this text was held to: 4.5 normally, 3.0 for large text. */
  floor: number;
  /** True when the element carries large text, which has a lower floor. */
  isLargeText: boolean;
}

export interface AuditOptions {
  /** Body-text floor. Defaults to the constitution's 4.5. */
  bodyFloor?: number;
  /** Large-text floor. Defaults to the constitution's 3.0. */
  largeFloor?: number;
  /**
   * Skip subtrees matching these selectors. The standing exemption is
   * DR-001/A2: text over a photograph has no single ground to measure against.
   */
  skipSelectors?: string[];
  /** Injected so tests can drive this without a real browser. */
  getComputedStyle?: (el: Element) => CSSStyleDeclaration;
}

const DEFAULT_SKIP = [
  '[data-contrast-audit="skip"]',
  // DR-001/A2: media overlays sit on caller-supplied images.
  '[data-media-overlay]',
  // Canvas and SVG paint their own pixels; there is no CSS ground to read.
  'svg',
  'canvas',
];

type Rgb = [number, number, number];

/** Parse `rgb()` / `rgba()`, which is the only form getComputedStyle returns. */
export function parseColor(value: string): { rgb: Rgb; alpha: number } | null {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.%]+))?\s*\)/i.exec(value);
  if (!m) return null;
  let alpha = 1;
  if (m[4] !== undefined) {
    alpha = m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
  }
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])] as Rgb, alpha };
}

export function luminance([r, g, b]: Rgb): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function composite(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  return fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha))) as Rgb;
}

/**
 * The ground an element actually sits on: walk up until something paints an
 * opaque-enough colour, compositing translucent layers on the way.
 *
 * This is the part a static test cannot do. `--ml-color-surface-card` is an
 * 8.6% wash; what it RESOLVES to depends entirely on which of the four tiers is
 * behind it, and only the live tree knows that.
 */
export function resolvedBackground(el: Element, read: (e: Element) => CSSStyleDeclaration): Rgb {
  const layers: Array<{ rgb: Rgb; alpha: number }> = [];
  let node: Element | null = el;
  while (node) {
    const parsed = parseColor(read(node).backgroundColor || '');
    if (parsed && parsed.alpha > 0) {
      layers.push(parsed);
      if (parsed.alpha >= 0.999) break;
    }
    node = node.parentElement;
  }
  // Nothing opaque found: the document ground is the last resort. White is the
  // browser default and the honest assumption when no ancestor paints.
  let ground: Rgb =
    layers.length && layers[layers.length - 1].alpha >= 0.999 ? layers.pop()!.rgb : [255, 255, 255];
  for (let i = layers.length - 1; i >= 0; i--) {
    ground = composite(layers[i].rgb, layers[i].alpha, ground);
  }
  return ground;
}

/** WCAG large text: >= 24px, or >= 18.66px when bold. */
export function isLarge(style: CSSStyleDeclaration): boolean {
  const px = parseFloat(style.fontSize || '16');
  const weight = Number(style.fontWeight) || (style.fontWeight === 'bold' ? 700 : 400);
  return px >= 24 || (px >= 18.66 && weight >= 700);
}

function describe(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  let depth = 0;
  while (node && depth < 4) {
    const id = node.id ? `#${node.id}` : '';
    const cls =
      typeof node.className === 'string' && node.className
        ? '.' + node.className.trim().split(/\s+/).slice(0, 2).join('.')
        : '';
    parts.unshift(`${node.tagName.toLowerCase()}${id}${cls}`);
    node = node.parentElement;
    depth++;
  }
  return parts.join(' > ');
}

/** True when the element renders its own visible text, rather than only children's. */
function hasOwnText(el: Element): boolean {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3 && (node.textContent ?? '').trim().length > 0) return true;
  }
  return false;
}

/**
 * Walk `root` and return every text element whose contrast is under its floor.
 *
 * Elements are considered only when they render their OWN text, so a wrapper is
 * not reported for its children's colours and one defect is one finding.
 */
export function auditContrast(root: Element, options: AuditOptions = {}): ContrastFinding[] {
  const bodyFloor = options.bodyFloor ?? 4.5;
  const largeFloor = options.largeFloor ?? 3.0;
  const skip = [...DEFAULT_SKIP, ...(options.skipSelectors ?? [])];
  const read =
    options.getComputedStyle ??
    ((el: Element) => (el.ownerDocument.defaultView as Window).getComputedStyle(el));

  const findings: ContrastFinding[] = [];
  const all = [root, ...Array.from(root.querySelectorAll('*'))];

  for (const el of all) {
    if (skip.some((s) => el.matches?.(s) || el.closest?.(s))) continue;
    if (!hasOwnText(el)) continue;

    const style = read(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    if (Number(style.opacity) === 0) continue;

    const fg = parseColor(style.color || '');
    if (!fg) continue;

    const bg = resolvedBackground(el, read);
    // Text can itself be translucent; composite it before measuring.
    const ink = fg.alpha >= 0.999 ? fg.rgb : composite(fg.rgb, fg.alpha, bg);
    const ratio = contrastRatio(ink, bg);
    const large = isLarge(style);
    const floor = large ? largeFloor : bodyFloor;

    if (ratio < floor) {
      findings.push({
        element: el,
        path: describe(el),
        sample: (el.textContent ?? '').trim().slice(0, 60),
        foreground: style.color,
        background: `rgb(${bg.join(', ')})`,
        ratio,
        floor,
        isLargeText: large,
      });
    }
  }
  return findings.sort((a, b) => a.ratio - b.ratio);
}

/** Format findings for a console a human will actually read. */
export function formatContrastAudit(findings: ContrastFinding[]): string {
  if (!findings.length) return 'contrast audit: clean';
  const lines = [`contrast audit: ${findings.length} element(s) under floor (DR-001)`];
  for (const f of findings) {
    lines.push(
      `  ${f.ratio.toFixed(2)}:1 (floor ${f.floor})  "${f.sample}"\n` +
        `      ${f.foreground} on ${f.background}\n` +
        `      ${f.path}`,
    );
  }
  return lines.join('\n');
}
