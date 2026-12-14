/* Approval line and Monday compare copy, verbatim from ApprovalLine.dc.html and
 * Monday.dc.html; one row per line so it reads against the mockups directly. */

export interface ApprovalItem {
  label: string;
  ex: string;
  guard: string;
}

export type ApprovalColumnId = 'alone' | 'yes' | 'never';

export interface ApprovalColumn {
  id: ApprovalColumnId;
  tag: string;
  title: string;
  sub: string;
  /** Badge ink; each tone reads above 4.5:1 on the card grounds. */
  tone: string;
  items: ApprovalItem[];
}

// prettier-ignore
export const APPROVAL_COLS: ApprovalColumn[] = [
  { id: 'alone', tag: 'On his own', title: 'Reads and drafts', sub: 'Reading and drafting never changes anything outside the chat.', tone: '#377a41', items: [
    { label: 'Read your workspace', ex: 'Asked about a grant, Phil reads the award terms, your program outcomes and the spending coded to it before he answers.', guard: 'He reads only the workspace you are signed into.' },
    { label: 'Search public records', ex: 'Funder 990-PF filings, grant guidelines and IRS status, fetched and cited in the answer.', guard: 'Every figure carries its source, or it is removed.' },
    { label: 'Draft', ex: 'Letters of inquiry, progress reports, thank-you notes and appeals, written in your voice from your own past letters.', guard: 'A draft is only a draft. It stays in the workspace.' },
    { label: 'Suggest', ex: 'Expense codes, the next donor to call, the funder that fits best, each with the reason it was suggested.', guard: 'A suggestion changes nothing until you accept it.' },
  ] },
  { id: 'yes', tag: 'With your yes', title: 'Waits for you', sub: 'Anything that leaves the workspace or changes your records waits on a card.', tone: '#896722', items: [
    { label: 'Send an email', ex: 'Four thank-you notes wait as one card. You read them, change a line, and approve.', guard: "Sent from your address, logged on each donor's record." },
    { label: 'Submit a grant', ex: 'The final application is staged with a checklist of every required attachment.', guard: 'Nothing reaches a funder without your approval.' },
    { label: 'Change your records', ex: '38 expenses coded and ready to post. You approve the batch or open any one of them.', guard: 'Each change shows what it was and what it becomes.' },
    { label: 'Publish or share', ex: 'A board report or a volunteer post is prepared, then held for you.', guard: 'You choose who sees it and when.' },
  ] },
  { id: 'never', tag: 'Never', title: 'Stays with people', sub: 'Some things are not his to do, however the question is asked.', tone: '#8a3b2e', items: [
    { label: 'Make up a number', ex: 'If Phil cannot find a source for a figure, he says so instead of guessing.', guard: 'Uncited claims are stripped before the answer reaches you.' },
    { label: 'Move money', ex: 'Phil can prepare a payment summary for your team. Paying stays with your team.', guard: 'There is no payment action for Phil to take.' },
    { label: 'Sign for you', ex: 'Phil drafts the letter. The signature line is yours.', guard: 'Letters go out under your name, and only after you approve.' },
  ] },
];

export interface MondayNote {
  label?: string;
  alert?: boolean;
  text: string;
  sticky?: boolean;
  tilt: number;
}

/** The "Without Phil" pile: inbox, spreadsheet, sticky note and the rest. */
// prettier-ignore
export const MONDAY_BEFORE: MondayNote[] = [
  { label: 'INBOX, UNREAD', alert: true, text: 'County Aging Services: reminder, your progress report is due November 1.', tilt: -1.2 },
  { label: 'AUGUST_EXPENSES_v3.xlsx', text: '42 rows. Column F, "category", is empty.', tilt: 0.8 },
  { text: 'Thank Maria!! (doubled her gift?)', sticky: true, tilt: -2 },
  { label: 'RIVERSIDE_GUIDELINES.pdf, 38 pages', text: 'Do we even qualify? Deadline is somewhere in here.', tilt: 1.4 },
  { label: 'CALENDAR, THURSDAY', alert: true, text: 'Board meeting. Treasurer wants a cash outlook.', tilt: -0.6 },
  { label: 'TEXT FROM A DRIVER', text: "Can't do Tuesday routes anymore, sorry.", tilt: 0.9 },
];

export interface MondayReady {
  text: string;
  state: string;
  accent: string;
  ask: boolean;
}

// prettier-ignore
export const MONDAY_READY: MondayReady[] = [
  { text: 'Progress report for County Aging Services, drafted from your outcomes', state: 'Needs your yes', accent: '#9b59b6', ask: true },
  { text: '38 of 42 August expenses coded, 4 flagged for you', state: 'Needs your yes', accent: '#22c55e', ask: true },
  { text: 'Thank-you note to Maria Chen, in your voice', state: 'Needs your yes', accent: '#db2777', ask: true },
  { text: 'Riverside Community Foundation fits. Deadline October 15', state: 'Ready to read', accent: '#9b59b6', ask: false },
  { text: "Six-month cash outlook for Thursday's board meeting", state: 'Ready to read', accent: '#22c55e', ask: false },
];

/** Where the compare divider starts, in percent. */
export const MONDAY_START = 45;

/** Clip for the "With Phil" layer at a slider value (0 to 100). */
export const mondayClip = (v: number): string => `inset(0 0 0 ${v}%)`;
