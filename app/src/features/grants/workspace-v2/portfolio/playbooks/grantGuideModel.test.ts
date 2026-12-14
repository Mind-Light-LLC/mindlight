import { describe, expect, it } from 'vitest';
import source from '../../../../../../scripts/tools/sector-corpus/playbooks/grant-writing.v1.md?raw';
import { buildGrantGuide, GUIDE_CHAPTERS } from './grantGuideModel';

const publishedBody = source.split('---BODY---')[1].split('---END BODY---')[0].trim();

describe('grant guide source index', () => {
  it('indexes every section of the published grant-writing source without rewriting it', () => {
    const guide = buildGrantGuide('grant-writing', publishedBody);
    expect(guide).not.toBeNull();
    if (!guide) throw new Error('Expected the published guide');
    expect(guide.additional).toEqual([]);
    expect(guide.introduction).toMatch(/^Grant writing guidance/);
    for (const chapter of GUIDE_CHAPTERS)
      expect(guide.sections[chapter.id].length).toBeGreaterThan(0);
    const sections = Object.values(guide.sections).flat();
    expect([...new Set(sections.map((section) => section.number))].sort()).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
    for (const section of sections) expect(publishedBody).toContain(section.original);
    expect(guide.sections.approach[0]).toBe(guide.sections.results[0]);
  });

  it('keeps unmatched numbered sections and multiline text available', () => {
    const text =
      'Intro.\r\n\r\n4. Needs statement. Use records.\r\n\r\nKeep this continuation.\r\n\r\n10. New section. Preserve this too.';
    const guide = buildGrantGuide('grant-writing', text);
    expect(guide?.sections.need[0].text).toBe('Use records.\r\n\r\nKeep this continuation.');
    expect(guide?.additional).toEqual(['10. New section. Preserve this too.']);
  });

  it('preserves unfamiliar and malformed headings instead of guessing a chapter', () => {
    const guide = buildGrantGuide(
      'grant-writing',
      '1. Budget. Cost it.\n2. New rule\n3. constructor. Do not lose this.',
    );
    expect(guide?.additional).toEqual(['2. New rule', '3. constructor. Do not lose this.']);
  });

  it('falls back to the complete text for other sources or an unfamiliar structure', () => {
    expect(buildGrantGuide('other-guide', '1. Budget. Unrelated advice.')).toBeNull();
    expect(buildGrantGuide('grant-writing', 'An unstructured replacement source.')).toBeNull();
    expect(buildGrantGuide('grant-writing', '')).toBeNull();
  });
});
