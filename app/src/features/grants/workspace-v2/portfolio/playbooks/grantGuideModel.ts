export const STANDING_GRANT_RULES = [
  {
    id: 'who-signs',
    title: 'Who signs what',
    badge: 'Not saved',
    body: 'No sign-off rule is saved for this organization. A named person still has to approve an application before it goes out.',
  },
  {
    id: 'minimum-fit',
    title: 'Minimum fit before we apply',
    body: 'No geography, budget, or match limit is saved for this organization. Fit is not scored from a default state or a default budget.',
  },
  {
    id: 'voice',
    title: 'Voice',
    body: 'Plain and specific. Cite the program or report behind every number. Do not promise an outcome the record does not measure.',
  },
  {
    id: 'budget-rules',
    title: 'Budget rules',
    body: 'No indirect rate is saved for this organization. Use the payroll allocation in Finance when one is recorded.',
  },
  {
    id: 'after-award',
    title: 'After an award',
    body: 'Recording an award is what puts reporting dates on the calendar and a restricted fund in Finance. This page does not create them.',
  },
] as const;

export const FUNDER_TYPE_PLAYBOOKS = [
  {
    id: 'federal',
    title: 'Federal',
    body: 'Federal applications often need SAM.gov, an SF-424, and an indirect-rate agreement. This organization has no federal checklist saved.',
  },
  {
    id: 'community-foundations',
    title: 'Community foundations',
    body: 'Name the place you serve and the partners on your record. No community-foundation playbook is saved for this organization.',
  },
] as const;

export const GUIDE_CHAPTERS = [
  { id: 'fit', label: 'Fit', question: 'Is this the right opportunity?' },
  { id: 'need', label: 'Need', question: 'What does your community need?' },
  { id: 'approach', label: 'Approach', question: 'What will you do?' },
  { id: 'results', label: 'Results', question: 'What will change?' },
  { id: 'budget', label: 'Budget', question: 'What will it cost?' },
  { id: 'review', label: 'Review', question: 'Is the application ready?' },
] as const;

export type GuideChapterId = (typeof GUIDE_CHAPTERS)[number]['id'];

export interface GuideSection {
  number: string;
  title: string;
  text: string;
  original: string;
}

export interface GrantGuide {
  introduction: string;
  sections: Record<GuideChapterId, GuideSection[]>;
  additional: string[];
}

const HEADING_CHAPTERS: Record<string, readonly GuideChapterId[]> = {
  'decompose before drafting': ['fit'],
  'weight effort by points': ['fit'],
  'pursue or pass honestly': ['fit'],
  'needs statement': ['need'],
  'program design': ['approach', 'results'],
  budget: ['budget'],
  'capacity, told honestly': ['approach'],
  'voice and evidence': ['review'],
  'after the decision': ['review'],
};

// This is an index into a known source, not inferred or generated grant advice.
export function buildGrantGuide(slug: string, body: string): GrantGuide | null {
  if (slug !== 'grant-writing') return null;
  const guide: GrantGuide = {
    introduction: '',
    sections: { fit: [], need: [], approach: [], results: [], budget: [], review: [] },
    additional: [],
  };
  const paragraphs = body.trim().split(/\r?\n(?=\d+[.)]\s)/);
  let recognized = 0;
  for (const paragraph of paragraphs) {
    const original = paragraph.trim();
    const match = /^(\d+)[.)]\s+([^\n.]+)\.\s*([\s\S]*)$/.exec(original);
    if (!match) {
      if (!guide.introduction && !/^\d+[.)]\s/.test(original)) {
        guide.introduction = original;
      } else if (original) {
        guide.additional.push(original);
      }
      continue;
    }
    const [, number, title, text] = match;
    const heading = title.toLowerCase().trim();
    const chapters = Object.prototype.hasOwnProperty.call(HEADING_CHAPTERS, heading)
      ? HEADING_CHAPTERS[heading]
      : undefined;
    if (!chapters) {
      guide.additional.push(original);
      continue;
    }
    const section = { number, title, text, original };
    for (const chapter of chapters) guide.sections[chapter].push(section);
    recognized += 1;
  }
  return recognized > 0 ? guide : null;
}
