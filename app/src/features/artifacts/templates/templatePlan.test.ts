import { describe, expect, it } from 'vitest';
import { EVIDENCE_KINDS } from '@api';
import { DISCIPLINES, DISCIPLINE_FOLDERS, type Discipline } from '@lib/disciplines';
import { ARTIFACT_TEMPLATES, artifactTemplate, type ArtifactTemplate } from './templates.generated';
import {
  blockedReason,
  planTemplate,
  templateEvidenceKinds,
  type EvidenceCounts,
} from './templatePlan';

function template(over: Partial<ArtifactTemplate> = {}): ArtifactTemplate {
  return {
    slug: 't',
    title: 'T',
    goal: 'g',
    workspace: 'team',
    sector: null,
    version: '1.0.0',
    sections: [],
    ...over,
  };
}

const section = (over: Partial<ArtifactTemplate['sections'][number]> = {}) => ({
  key: 's',
  heading: 'S',
  requires: [] as string[],
  minEvidence: 0,
  onMissing: 'state' as const,
  ...over,
});

describe('the shipped registry', () => {
  it('declares only evidence kinds the resolver knows', () => {
    // A section requiring a kind nothing can resolve renders as a permanently
    // empty heading. The generator refuses it; this pins the two vocabularies
    // together at test time as well, since the generator restates the list.
    for (const t of ARTIFACT_TEMPLATES) {
      for (const s of t.sections) {
        for (const kind of s.requires) {
          expect(EVIDENCE_KINDS as readonly string[]).toContain(kind);
        }
      }
    }
  });

  it('ships at least one template and looks them up by slug', () => {
    expect(ARTIFACT_TEMPLATES.length).toBeGreaterThan(0);
    expect(artifactTemplate('meeting-minutes')?.title).toBe('Meeting minutes');
    expect(artifactTemplate('nope')).toBeNull();
  });

  it('gives every section a unique key within its template', () => {
    for (const t of ARTIFACT_TEMPLATES) {
      const keys = t.sections.map((s) => s.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe('planTemplate', () => {
  const counts = (c: EvidenceCounts = {}): EvidenceCounts => c;

  it('fills a section when its evidence resolved', () => {
    const t = template({ sections: [section({ requires: ['outcome'], minEvidence: 1 })] });
    expect(planTemplate(t, counts({ outcome: 3 })).sections[0]).toMatchObject({
      outcome: 'fill',
      available: 3,
      required: 1,
    });
  });

  it('STATES absence by default rather than hiding it', () => {
    // The product decision: a reader must be able to tell "nothing happened"
    // from "nothing was recorded".
    const t = template({ sections: [section({ requires: ['outcome'], minEvidence: 1 })] });
    const plan = planTemplate(t, counts({ outcome: 0 }));
    expect(plan.sections[0].outcome).toBe('state-absence');
    // And it still renders, because stating absence IS the content.
    expect(plan.renderable).toHaveLength(1);
  });

  it('omits only when the template asked for omit', () => {
    const t = template({
      sections: [section({ requires: ['program'], minEvidence: 1, onMissing: 'omit' })],
    });
    const plan = planTemplate(t, counts({ program: 0 }));
    expect(plan.sections[0].outcome).toBe('omit');
    expect(plan.renderable).toHaveLength(0);
    expect(plan.blocked).toBe(false);
  });

  it('blocks the document when a block section has nothing', () => {
    const t = template({
      slug: 'impact',
      title: 'Impact story',
      sections: [section({ requires: ['outcome'], minEvidence: 1, onMissing: 'block' })],
    });
    const plan = planTemplate(t, counts({ outcome: 0 }));
    expect(plan.blocked).toBe(true);
    expect(blockedReason(plan)).toBe('Impact story needs outcome data before it can be written.');
  });

  it('treats a section with no requirement as prose, never blocked', () => {
    const t = template({
      sections: [section({ key: 'summary', requires: [], onMissing: 'block' })],
    });
    const plan = planTemplate(t, counts({}));
    // onMissing is irrelevant when nothing was required: there is no absence.
    expect(plan.sections[0].outcome).toBe('prose');
    expect(plan.blocked).toBe(false);
  });

  it('sums across every required kind rather than needing each', () => {
    const t = template({
      sections: [section({ requires: ['outcome', 'program'], minEvidence: 2 })],
    });
    expect(planTemplate(t, counts({ outcome: 2, program: 0 })).sections[0].outcome).toBe('fill');
  });

  it('reports which kinds contributed nothing, so a nudge can be specific', () => {
    const t = template({
      sections: [section({ requires: ['outcome', 'program'], minEvidence: 5 })],
    });
    const plan = planTemplate(t, counts({ outcome: 1, program: 0 }));
    expect(plan.sections[0].missingKinds).toEqual(['program']);
    expect(plan.missingKinds).toEqual(['program']);
  });

  it('minEvidence 0 with a requirement means use-it-if-present', () => {
    // This is what lets minutes fold in program updates without demanding them.
    const t = template({
      sections: [section({ requires: ['program'], minEvidence: 0, onMissing: 'omit' })],
    });
    expect(planTemplate(t, counts({ program: 1 })).sections[0].outcome).toBe('fill');
    expect(planTemplate(t, counts({ program: 0 })).sections[0].outcome).toBe('omit');
  });

  it('does not blur a missing kind into a satisfied one', () => {
    const t = template({
      sections: [
        section({ key: 'a', requires: ['outcome'], minEvidence: 1 }),
        section({ key: 'b', requires: ['donation'], minEvidence: 1 }),
      ],
    });
    const plan = planTemplate(t, counts({ outcome: 4, donation: 0 }));
    expect(plan.sections.map((s) => s.outcome)).toEqual(['fill', 'state-absence']);
    expect(plan.missingKinds).toEqual(['donation']);
  });

  it('blockedReason is null when nothing blocks', () => {
    const t = template({ sections: [section({ requires: ['outcome'], minEvidence: 1 })] });
    expect(blockedReason(planTemplate(t, counts({ outcome: 1 })))).toBeNull();
  });
});

describe('templateEvidenceKinds', () => {
  it('returns the distinct kinds so one resolve serves the whole document', () => {
    const t = template({
      sections: [
        section({ key: 'a', requires: ['outcome', 'program'] }),
        section({ key: 'b', requires: ['program', 'donation'] }),
        section({ key: 'c', requires: [] }),
      ],
    });
    expect(templateEvidenceKinds(t).sort()).toEqual(['donation', 'outcome', 'program']);
  });

  it('is empty for an all-prose template', () => {
    expect(templateEvidenceKinds(template({ sections: [section()] }))).toEqual([]);
  });
});

describe('template filing', () => {
  it('files every template into a real discipline and a real folder', () => {
    // The generator restates the discipline list, so this pins the two together:
    // a template filed into a discipline that does not exist would land the
    // finished board report in Unfiled and read as a bug rather than a choice.
    for (const t of ARTIFACT_TEMPLATES) {
      if (!t.filing) continue;
      expect(DISCIPLINES as readonly string[]).toContain(t.filing.discipline);
      const folders = DISCIPLINE_FOLDERS[t.filing.discipline as Discipline].map((f) => f.id);
      expect(folders, `${t.slug} -> ${t.filing.discipline}`).toContain(t.filing.folder);
    }
  });
});

describe('template basis', () => {
  /**
   * Restated from the generator's BASIS_STANDARDS, deliberately, exactly as the
   * discipline list above is restated. The generator is a Deno build script and
   * cannot import this file, so the two lists are pinned together by a test
   * rather than by the type system.
   *
   * Every entry is the `name` of a live row in `phil_sector_sources`, and every
   * one of those rows is `public_domain_us_federal` or `owned_original`.
   */
  const LICENSED_STANDARDS = [
    '2 CFR Part 200, Uniform Guidance (Subparts D and E focus)',
    'GAO Green Book, Standards for Internal Control in the Federal Government',
    'IRS Form 990 Instructions',
    'IRS Pub 1771, Charitable Contributions Substantiation and Disclosure',
    'IRS Pub 4221-PC, Compliance Guide for 501(c)(3) Public Charities',
    'IRS Pub 557, Tax-Exempt Status for Your Organization',
  ];

  it('cites only public-domain or owned standards', () => {
    // This is a licensing control, not a spelling check. The obvious way to
    // build a board report template is to copy a real nonprofit's published
    // annual report, and those are copyrighted and carry named donors,
    // beneficiary stories and photographs of identifiable people.
    for (const t of ARTIFACT_TEMPLATES) {
      for (const section of t.sections) {
        if (!section.basis) continue;
        expect(LICENSED_STANDARDS, `${t.slug}.${section.key}`).toContain(section.basis.standard);
        expect(section.basis.principle.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('ships no board-report template (retired 2026-09-23)', () => {
    // The board document is the Report Studio board package under
    // Finance > Reporting. A template here would put a second board report,
    // with its own numbers, back in the composer menu and in chat.
    expect(artifactTemplate('board-report')).toBeNull();
    expect(ARTIFACT_TEMPLATES.some((t) => /board/i.test(t.title))).toBe(false);
  });
});
