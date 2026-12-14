import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No org-written URL reaches a link unguarded (SEC-ORG-URL-01, 2026-09-28).
 *
 * `safeExternalHref` is the one guard for a URL somebody other than the viewer
 * wrote. It had no callers from 2026-07-21 while the public profile, the
 * unclaimed-donation modal and the map's crisis answer rendered the stored
 * `donation_url` and `website_url` as they were, and those columns are
 * writable by anon (MAP-1) and by any pending claimant. This pins the fix: an
 * `href={...}`, `src={...}` or `window.open(...)` whose expression names an org
 * URL field must call `safeExternalHref(` inside that same expression, or take
 * its value from a variable that already did.
 *
 * A tripwire, not a proof: a value laundered through an unrelated name is not
 * seen. Lines that are comments are skipped. A deliberate exception carries
 * `org-url-sink: allow` on the sink's line, with the reason beside it.
 */
const ROOT = join(process.cwd(), 'src');
const ORG_URL_FIELD = /\b(?:donationUrl|websiteUrl|donation_url|website_url)\b/;
const SINK = /\b(?:href|src)=\{|\bwindow\.open\(/g;
const GUARD = 'safeExternalHref(';
const ALLOW = 'org-url-sink: allow';
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

/** The balanced expression after a sink's opening brace or paren, capped. */
function expressionAt(text: string, openIndex: number): string {
  const open = text[openIndex];
  const close = open === '{' ? '}' : ')';
  const end = Math.min(text.length, openIndex + 600);
  let depth = 0;
  for (let i = openIndex; i < end; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return text.slice(openIndex + 1, i);
  }
  return text.slice(openIndex + 1, end);
}

/** 1-based line numbers of unguarded org-URL sinks in one file's text. */
function unguardedSinkLines(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(SINK)) {
    const at = match.index ?? 0;
    const lineStart = text.lastIndexOf('\n', at) + 1;
    const lineEnd = text.indexOf('\n', at);
    const line = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    if (COMMENT_LINE.test(line) || line.includes(ALLOW)) continue;
    const expression = expressionAt(text, at + match[0].length - 1);
    if (!ORG_URL_FIELD.test(expression) || expression.includes(GUARD)) continue;
    found.push(text.slice(0, at).split('\n').length);
  }
  return found;
}

function offenders(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      offenders(full, found);
      continue;
    }
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry) || /\.d\.ts$/.test(entry)) continue;
    const rel = relative(process.cwd(), full);
    for (const line of unguardedSinkLines(readFileSync(full, 'utf8'))) found.push(`${rel}:${line}`);
  }
  return found;
}

describe('org-written URLs reach links only through safeExternalHref', () => {
  it('finds no unguarded href, src or window.open fed an org URL field under src/', () => {
    expect(offenders(ROOT)).toEqual([]);
  });

  it('would catch each shape the unguarded sinks took', () => {
    for (const shape of [
      '<a href={donationUrl} target="_blank">',
      '<a href={responder.donationUrl}>',
      "window.open(model.websiteUrl, '_blank', 'noopener,noreferrer');",
      '<a href={(nonprofit.donationUrl || nonprofit.websiteUrl) as string}>',
      '<iframe src={org.website_url} />',
      '<a\n  href={\n    row.donation_url\n  }\n>',
    ]) {
      expect(unguardedSinkLines(shape), shape).toHaveLength(1);
    }
  });

  it('passes the guarded shapes, other fields, comments and the marked exception', () => {
    for (const shape of [
      '<a href={safeExternalHref(donationUrl)}>',
      "window.open(safeExternalHref(model.websiteUrl) ?? '', '_blank');",
      '<a href={donationHref}>',
      '<a href={giving.externalDonationUrl}>',
      ' * renders href={donationUrl} as it was stored',
      '// window.open(model.websiteUrl)',
      '<a href={row.website_url}> {/* org-url-sink: allow: staff-only, already checked server side */}',
    ]) {
      expect(unguardedSinkLines(shape), shape).toEqual([]);
    }
  });
});
