import { describe, expect, it } from 'vitest';

import { bokMarkdownFilename, buildBokMarkdown } from './bokMarkdown';
import type { BokSection } from '../bokSections';

const sections: BokSection[] = [
  {
    id: 'identity',
    heading: 'Who we are',
    blurb: 'Mission, legal status, and the basics of your organization.',
    facts: [
      {
        label: 'Mission',
        value: 'Bring verified light to nonprofit work.',
        source: 'mission_ledger',
      },
      { value: 'Founded in 2019.', source: 'memory', provenance: 'provided' },
      { value: 'Registered 501(c)(3).', source: 'memory', provenance: 'inferred' },
    ],
  },
  {
    id: 'funding',
    heading: 'Funders & money',
    blurb: 'Grants, donors, and budget.',
    facts: [{ label: 'Donations received', value: '3 gifts totaling $750', source: 'funding' }],
  },
  { id: 'community', heading: 'Who we serve', blurb: 'The communities you serve.', facts: [] },
];

describe('buildBokMarkdown', () => {
  it('serializes deterministically with an injectable generatedAt (golden)', () => {
    const output = buildBokMarkdown({
      orgName: 'Mind Light Films',
      aboutContent: 'We are a verified-first film nonprofit.',
      sections,
      generatedAt: '2026-07-05',
    });
    expect(output).toBe(
      [
        '# Mind Light Films: Organizational Knowledge',
        '',
        'Generated 2026-07-05 via mindlight.studio.',
        '',
        '## About',
        '',
        'We are a verified-first film nonprofit.',
        '',
        '## Who we are',
        '',
        '_Mission, legal status, and the basics of your organization._',
        '',
        '- **Mission:** Bring verified light to nonprofit work.',
        '- Founded in 2019. _(you told Phil)_',
        '- Registered 501(c)(3). _(Phil inferred this)_',
        '',
        '## Funders & money',
        '',
        '_Grants, donors, and budget._',
        '',
        '- **Donations received:** 3 gifts totaling $750',
        '',
      ].join('\n'),
    );
  });

  it('omits sections with no facts', () => {
    const output = buildBokMarkdown({
      orgName: null,
      aboutContent: null,
      sections,
      generatedAt: '2026-07-05',
    });
    expect(output).not.toContain('Who we serve');
  });

  it('produces a valid minimal document for an empty model', () => {
    const output = buildBokMarkdown({
      orgName: null,
      aboutContent: null,
      sections: [],
      generatedAt: '2026-07-05',
    });
    expect(output.startsWith('# Organizational Knowledge')).toBe(true);
    expect(output).toContain('Generated 2026-07-05 via mindlight.studio.');
    expect(output.endsWith('\n')).toBe(true);
  });

  it('carries no donor identity fields for a full fixture', () => {
    const output = buildBokMarkdown({
      orgName: 'Org',
      aboutContent: null,
      sections,
      generatedAt: '2026-07-05',
    });
    expect(output).not.toMatch(/donor(Name|Email|_name|_email)/i);
    expect(output).not.toMatch(/[\w.]+@[\w.]+/);
  });

  it('builds a safe filename', () => {
    expect(bokMarkdownFilename('Mind Light Films')).toBe('mind-light-films-body-of-knowledge.md');
    expect(bokMarkdownFilename(null)).toBe('organization-body-of-knowledge.md');
  });
});
