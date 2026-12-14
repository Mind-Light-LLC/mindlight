/* Ask Phil playground copy, verbatim from Main.dc.html. Illustrative workspace:
 * every name and figure is an example, and the page says so. */

/** One answer segment: its text and the 1-based source it cites, or 0. */
export type PhilSegment = [text: string, cite: number];

export interface PhilStaged {
  kind: string;
  title: string;
  lines: string[];
  approve: string;
  done: string;
}

export interface PhilQuestion {
  q: string;
  tools: string[];
  segs: PhilSegment[];
  sources: string[];
  staged: PhilStaged;
}

export type PhilAreaId = 'grants' | 'donors' | 'programs' | 'finances';

export interface PhilArea {
  id: PhilAreaId;
  label: string;
  accent: string;
  qs: [PhilQuestion, PhilQuestion];
}

// prettier-ignore
export const PHIL_AREAS: PhilArea[] = [
  { id: 'grants', label: 'Grants', accent: '#9b59b6', qs: [
    { q: 'Which funders fit our meal delivery program?',
      tools: ['reading your programs', 'searching funder records', 'checking eligibility and geography'],
      segs: [['Three funders fit, and one deadline is close. Riverside Community Foundation funds senior nutrition in your county and closes October 15.', 1],
        [' The Hartwell Trust gave to two food programs like yours last year.', 2],
        [' Your meal program already has the outcomes both ask for.', 3]],
      sources: ['Riverside Community Foundation, grant guidelines page, read today', 'Hartwell Trust, 990-PF 2024, schedule of grants', 'Your program: Meals on Wheels, 212 seniors served this year'],
      staged: { kind: 'Letter of inquiry', title: 'LOI draft to Riverside Community Foundation',
        lines: ['Addressed to the program officer named on their site', "Built from your mission and this year's outcomes", 'One page, their stated limit'],
        approve: 'Approve draft', done: 'Saved to Grants as a draft. Nothing was sent.' } },
    { q: 'Write the progress report for the county award',
      tools: ['reading the award terms', 'reading program outcomes', 'reading grant spending'],
      segs: [['The report is due November 1. You promised 200 seniors served and you are at 212.', 1],
        [' You have spent $31,400 of the $40,000 award,', 2],
        [' so the remaining $8,600 needs one line in the narrative. I marked two sentences for you to check.', 0]],
      sources: ['County Aging Services award letter, section 4, reporting terms', 'Coded expenses tagged to this award, through August 31'],
      staged: { kind: 'Progress report', title: 'Progress report draft, County Aging Services',
        lines: ['Outcomes filled from your program records', 'Budget table from coded expenses', '2 sentences flagged for you'],
        approve: 'Approve draft', done: 'Saved to the award. Submitting is still your call.' } },
  ] },
  { id: 'donors', label: 'Donors', accent: '#db2777', qs: [
    { q: 'Who should I thank this week?',
      tools: ["reading this week's gifts", 'reading donor history', 'reading your past thank-you letters'],
      segs: [['Four people gave this week. Two are first-time donors,', 1],
        [' and Maria Chen doubled her gift from last year.', 2],
        [' I drafted a note for each, in your voice.', 3]],
      sources: ['Gifts received September 15 to 21, 4 records', 'Maria Chen, giving history since 2021', 'Your past thank-you letters, used as a voice sample'],
      staged: { kind: 'Email, 4 recipients', title: '4 thank-you notes',
        lines: ['A personal line for each, from their history', 'Signed by you, not by Phil', 'Sent from your email only after you approve'],
        approve: 'Approve and send', done: "Sent from your email. Each note is logged on the donor's record." } },
    { q: 'Brief me before I meet Maria Chen',
      tools: ['reading her donor record', 'reading gift history', 'reading notes from past meetings'],
      segs: [['Maria has given $4,850 over four years,', 1],
        [' mostly to the meal program.', 2],
        [' Last time you met, she asked about volunteer shifts.', 3],
        [' A good ask is a program visit, not a larger gift yet.', 0]],
      sources: ['Donor record, Maria Chen', 'Gift history, 7 gifts, 5 designated to Meals on Wheels', 'Meeting note, March 12'],
      staged: { kind: 'Meeting brief', title: 'One-page brief, Maria Chen',
        lines: ['Talking points and one suggested ask', 'Printable', 'Saved to her donor record'],
        approve: 'Save brief', done: "Saved to Maria's record." } },
  ] },
  { id: 'programs', label: 'Programs', accent: '#059669', qs: [
    { q: 'How is the meal delivery program doing?',
      tools: ['reading program outcomes', 'reading delivery logs', 'reading the program budget'],
      segs: [['On track. 212 of 200 seniors served this year.', 1],
        [' Cost per meal rose from $6.10 to $6.85, mostly fuel.', 2],
        [' Volunteer drivers are down to 9 of the 14 you need.', 3]],
      sources: ['Program outcomes, January to August', 'Program expenses divided by meals delivered', 'Volunteer roster, active drivers'],
      staged: { kind: 'Volunteer post', title: 'Call for 5 volunteer drivers',
        lines: ['Short post for your volunteer list', 'Names the 5 open routes', 'Goes out only when you approve'],
        approve: 'Approve post', done: 'Posted to your volunteer list.' } },
    { q: 'Set up our new after-school tutoring program',
      tools: ['reading your mission', 'reading your other programs'],
      segs: [['I drafted the program with a goal, one outcome to measure, and a starting budget.', 1],
        [' Two things I could not know: your start date and how many students you can take. I left those blank rather than guess.', 0]],
      sources: ['Your mission statement and existing program structure'],
      staged: { kind: 'New program', title: 'After-school tutoring',
        lines: ['Goal, outcome and budget drafted', '2 blanks left for you: start date, capacity', 'Nothing is created until you approve'],
        approve: 'Create program', done: 'Program created in Programs.' } },
  ] },
  { id: 'finances', label: 'Finances', accent: '#22c55e', qs: [
    { q: "Code last month's expenses",
      tools: ['reading 42 uncoded transactions', 'reading your chart of accounts', 'reading how you coded before'],
      segs: [['I coded 38 of 42', 1],
        [' the way you coded similar ones before.', 2],
        [' Four I could not place with confidence, so I left them for you.', 3]],
      sources: ['August bank feed, 42 transactions', 'Your coding history, same vendors', '4 transactions flagged: new vendors'],
      staged: { kind: '38 changes', title: 'Coded expenses for August',
        lines: ['Each shows the rule it followed', '4 left uncoded and flagged for you', 'Posts to your books only when you approve'],
        approve: 'Approve 38', done: 'Posted. Each change shows what it was before.' } },
    { q: 'Can we cover the next six months?',
      tools: ['reading bank balances', 'reading awarded grants and pledges', 'reading monthly spending'],
      segs: [['Yes, with one thin month. You have $184,000 on hand', 1],
        [' and $96,000 in awarded grants still to arrive.', 2],
        [' At your average spend of $41,000 a month, February dips under one month of cash.', 3]],
      sources: ['Bank balances as of this morning', 'Awarded grants with payment dates', 'Average monthly spending, last 12 months'],
      staged: { kind: 'Report', title: 'Six-month cash outlook',
        lines: ['Month by month, each source named', 'February flagged', 'Ready to share with your board'],
        approve: 'Save to reports', done: 'Saved to Reports.' } },
  ] },
];

/** Delay between playground steps, as in the mockup. */
export const PHIL_STEP_MS = 650;

/** Steps in one run: one per tool, then the answer, then the staged card. */
export const totalSteps = (question: PhilQuestion): number => question.tools.length + 2;
