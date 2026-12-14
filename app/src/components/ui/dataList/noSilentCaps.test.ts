import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No silent caps (contract rule C7, D1.4c).
 *
 * A list a person scans and acts on row by row pages through `useDataList`.
 * A list that is a preview inside a card may stop at N, but then N is a named
 * constant with a comment saying why, the count of what is hidden is shown,
 * and there is a door to the full list where one exists. What is not allowed
 * is the thing D1.4 kept finding: a bare `.slice(0, 50)` on a rendered list
 * with nothing beside it, so the 51st row is simply gone and nobody can tell.
 *
 * The detector is deliberately narrow, so that every hit is a rendered list:
 * a numeric `.slice(0, N)` that is mapped straight into JSX, or assigned on
 * one line to a name that is mapped later in the file. A named constant does
 * not match, which is the point: naming the cap is how a preview declares
 * itself. String slices (`name.split(' ').slice(0, 2)` for a monogram) are
 * skipped, since they are not lists of records.
 *
 * Every entry below is a preview that predates the rule and has not yet
 * named its cap. The reason is what a reviewer checks against; an entry
 * retires the day its file names the constant, and an entry that matches
 * nothing fails the run, so the list cannot hold a stale exemption.
 */
const ROOT = process.cwd();
const FEATURES = join(ROOT, 'src/features');

const ALLOWLIST: Record<string, string> = {
  'src/features/campaigns/CaseBuilder.tsx':
    'four related campaigns beside the selected one; the Campaigns tab is the list',
  'src/features/creation-studio/WhyNowStrip.tsx':
    'three suggested prompts on a strip; suggestions, not records',
  'src/features/donor-hub/components/VolunteeringTab.tsx':
    'latest five logged-hours entries on the donor hub recap; no fuller list exists yet',
  'src/features/events/event-manager/components/EventManagerPanels.tsx':
    'five gallery thumbnails beside the upload control; a media strip',
  'src/features/events/tabs/components/DoorScannerShareCard.tsx':
    'six newest scanner links, with "N active, M total" stated above them',
  'src/features/files/components/IngestSummaryCard.tsx':
    'three facts in an ingest summary card; the full extraction opens from the card',
  'src/features/financials/components/MissionCostOverviewPanel.tsx':
    'top five program buckets in an overview panel; the Spending tab is the breakdown',
  'src/features/financials/components/RevenueCompositionOverview.tsx':
    'top five programs and campaigns in the revenue overview; RevenueDimensionBreakdown is the list',
  'src/features/financials/tabs/reporting/board-package/BoardPacksOverview.tsx':
    'declared preview of board pack lines on the overview card; the pack sheet holds every line',
  'src/features/map/components/DiscoveryCrisisAnswer.tsx':
    'three source citations under a crisis headline',
  'src/features/phil/components/PhilSpreadsheetUploadCard.tsx':
    'preview rows and errors on an upload card; the full spreadsheet is staged for import',
  'src/features/phil/side-portal/SidePortalLiveDraftEditorFields.tsx':
    'four recipient pills inline on a segment-mailer draft, with "+N more" shown beside them',
  'src/features/team/internal/components/chat/ChannelSidebar.tsx':
    'eight suggested members to message, narrowed by the search box above',
  'src/features/team/internal/components/chat/SeenReceipts.tsx':
    'four reader avatars on a message; every name is in the title',
  'src/features/team/internal/components/chat/TypingIndicator.tsx':
    'four typists; presence, not records',
  'src/features/volunteers/components/import-modal/FieldMappingStep.tsx':
    'three sample rows under the field mapping; the import sends every row',
};

function renderedFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) renderedFiles(full, out);
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(full);
  }
  return out;
}

/** `.slice(0, 12).map(` or `.slice(0, 12)).map(`, whitespace and newlines allowed. */
const MAPPED = /\.slice\(\s*0\s*,\s*\d+\s*\)\)?\s*\.map\(/g;
/** `const shown = rows.slice(0, 4);` on one line, mapped somewhere later. */
const ASSIGNED = /const\s+(\w+)\s*=\s*[^;\n]*\.slice\(\s*0\s*,\s*\d+\s*\);/g;
/** A string being split into pieces, not a list of records. */
const STRING_PIECES = /\.split\([^)]*\)\s*$/;

function lineOf(src: string, index: number): number {
  return src.slice(0, index).split('\n').length;
}

export function silentCaps(src: string): number[] {
  const lines: number[] = [];
  for (const m of src.matchAll(MAPPED)) {
    if (STRING_PIECES.test(src.slice(Math.max(0, m.index - 80), m.index))) continue;
    lines.push(lineOf(src, m.index));
  }
  for (const m of src.matchAll(ASSIGNED)) {
    if (new RegExp(`\\b${m[1]}\\.map\\(`).test(src)) lines.push(lineOf(src, m.index));
  }
  return lines;
}

describe('no silent caps on rendered lists', () => {
  const hits = new Map<string, number[]>();
  for (const file of renderedFiles(FEATURES)) {
    const lines = silentCaps(readFileSync(file, 'utf8'));
    if (lines.length) hits.set(relative(ROOT, file), lines);
  }

  it('every bare numeric slice mapped into a list is a declared preview', () => {
    const undeclared = [...hits.entries()]
      .filter(([file]) => !(file in ALLOWLIST))
      .map(([file, lines]) => `${file}:${lines.join(',')}`);
    expect(
      undeclared,
      'A rendered list stops at a bare number. Page it through useDataList, or name the cap ' +
        'in a constant with a comment, show the hidden count, and add a door to the full list.',
    ).toEqual([]);
  });

  it('every allowlisted preview still exists, so the list holds no stale exemption', () => {
    const stale = Object.keys(ALLOWLIST).filter((file) => !hits.has(file));
    expect(stale, 'Named its cap or was deleted: remove the entry.').toEqual([]);
  });

  it('every allowlist entry says why', () => {
    for (const [file, reason] of Object.entries(ALLOWLIST)) {
      expect(reason.trim().length, file).toBeGreaterThan(10);
    }
  });

  it('reads the shapes it is meant to and skips the ones it is not', () => {
    expect(silentCaps('{rows.slice(0, 6).map((r) => <li />)}')).toEqual([1]);
    expect(silentCaps('{(a || []).slice(0, 5).map((r) => r)}')).toEqual([1]);
    expect(silentCaps('const shown = rows.slice(0, 4);\n{shown.map((r) => r)}')).toEqual([1]);
    expect(silentCaps('{rows.slice(0, PREVIEW).map((r) => r)}')).toEqual([]);
    expect(silentCaps('name.split(/\\s+/).slice(0, 2).map((w) => w[0])')).toEqual([]);
    expect(silentCaps('const id = key.slice(0, 8);')).toEqual([]);
  });
});
