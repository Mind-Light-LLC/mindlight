import { describe, expect, it } from 'vitest';
import { normalizePhilAssistantMarkdown } from './normalizePhilAssistantMarkdown';

describe('normalizePhilAssistantMarkdown', () => {
  it('breaks inline headers onto their own lines', () => {
    const input = 'Hello world. ## What I Can Do for You - Check grants';
    const out = normalizePhilAssistantMarkdown(input);
    expect(out).toContain('Hello world.\n\n## What I Can Do for You');
    expect(out).toContain('\n\n- Check grants');
  });

  it('unwraps a header stuck inside a bullet', () => {
    const input = 'Intro line.\n- ## Proposed Program: Pathways Mentoring\n- Second bullet';
    const out = normalizePhilAssistantMarkdown(input);
    expect(out).toContain('\n## Proposed Program: Pathways Mentoring');
    expect(out).not.toContain('- ##');
    expect(out).toContain('\n- Second bullet');
  });

  it('adds the missing space after multi-hash headers but leaves #hashtags alone', () => {
    const out = normalizePhilAssistantMarkdown('##Who It Serves\nWe love #community here.');
    expect(out).toContain('## Who It Serves');
    expect(out).toContain('#community');
    expect(out).not.toContain('# community');
  });

  it('leaves table rows and fenced code byte for byte', () => {
    const table = '| Fund | Note |\n| --- | --- |\n| General | -- |\n| Capital | done. - next |';
    const code = '```\na -- b. ## not a heading\n```';
    const out = normalizePhilAssistantMarkdown(`Intro -- here.\n\n${table}\n\n${code}`);
    expect(out).toContain(table);
    expect(out).toContain(code);
    expect(out.startsWith('Intro, here.')).toBe(true);
  });
});
