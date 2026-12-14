/* Illustrative workspace data for the Donors page. Names and figures are
   examples, not claims; the shapes mirror the real Donors workspace. */

export interface WorklistGroup {
  label: string;
  action: string;
  items: { name: string; why: string }[];
}

// prettier-ignore
export const WORKLIST: WorklistGroup[] = [
  { label: 'Say thank you', action: 'Draft thank-you', items: [
    { name: 'Maria Chen', why: 'Doubled her gift to $500 on Sep 20' },
    { name: 'The Ortega family', why: '$1,200 on Sep 18, their largest yet' },
    { name: 'Hometown Bank', why: 'Gala sponsorship renewed, $12,000' } ] },
  { label: 'Reaching out', action: 'Check in', items: [
    { name: 'Tarvinder Singh', why: '7 gifts, none since Aug 14 last year' },
    { name: 'Priya Natarajan', why: 'Lapsed 14 months, gave $4,250 in total' } ] },
  { label: 'Welcome your newest donors', action: 'Send a welcome', items: [
    { name: 'Jordan Blake', why: 'First gift, $50, from the fall appeal' } ] },
];

export type EventKind = 'Gift' | 'Note' | 'Call' | 'Meeting' | 'Email' | 'Letter' | 'Task';
export type TimelineFilter = 'All' | 'Gifts' | 'Notes' | 'Tasks';
export const TIMELINE_FILTERS: TimelineFilter[] = ['All', 'Gifts', 'Notes', 'Tasks'];

export interface DonorEvent {
  text: string;
  kind: EventKind;
  when: string;
}
export interface Donor {
  id: string;
  name: string;
  email: string;
  last: string;
  total: string;
  gifts: number;
  since: string;
  campaign: string;
  /** Gifts by year, 2021 to 2026. */
  byYear: number[];
  timeline: DonorEvent[];
}

export const YEARS = ['2021', '2022', '2023', '2024', '2025', '2026'];

// prettier-ignore
export const DONORS: Donor[] = [
  { id: 'singh', name: 'Tarvinder Singh', email: 'tsingh@example.org', last: 'Aug 14, 2025', total: '$4,250', gifts: 7, since: '2019', campaign: 'fall appeal', byYear: [400, 550, 600, 800, 1900, 0], timeline: [
    { text: 'Gift of $1,000, fall appeal', kind: 'Gift', when: 'Aug 14, 2025' },
    { text: 'Thank-you letter sent', kind: 'Letter', when: 'Aug 15, 2025' },
    { text: 'Called about the gala; will bring two guests', kind: 'Call', when: 'Jul 2, 2025' },
    { text: 'Send gala photos', kind: 'Task', when: 'Due Oct 1' } ] },
  { id: 'chen', name: 'Maria Chen', email: 'maria.chen@example.com', last: 'Sep 20, 2026', total: '$1,450', gifts: 5, since: '2022', campaign: 'monthly giving', byYear: [0, 0, 150, 250, 300, 750], timeline: [
    { text: 'Gift of $500, doubled from last year', kind: 'Gift', when: 'Sep 20, 2026' },
    { text: 'Draft thank-you waiting for your yes', kind: 'Task', when: 'Today' },
    { text: 'Met at the kitchen open house', kind: 'Meeting', when: 'May 3, 2026' } ] },
  { id: 'ortega', name: 'The Ortega family', email: 'ortega.fam@example.com', last: 'Sep 18, 2026', total: '$3,900', gifts: 9, since: '2020', campaign: 'fall appeal', byYear: [200, 300, 500, 700, 1000, 1200], timeline: [
    { text: 'Gift of $1,200, their largest yet', kind: 'Gift', when: 'Sep 18, 2026' },
    { text: 'Storm-week letter sent', kind: 'Letter', when: 'Dec 12, 2025' },
    { text: 'Invite to Thursday kitchen visit', kind: 'Task', when: 'Due Oct 8' } ] },
  { id: 'natarajan', name: 'Priya Natarajan', email: 'priya.n@example.org', last: 'Jul 30, 2025', total: '$4,250', gifts: 4, since: '2021', campaign: 'gala', byYear: [0, 500, 1250, 1500, 1000, 0], timeline: [
    { text: 'Gift of $1,000, gala table', kind: 'Gift', when: 'Jul 30, 2025' },
    { text: 'Lapsed 14 months; warm re-ask drafted', kind: 'Task', when: 'Today' },
    { text: 'Email: asked for the 990', kind: 'Email', when: 'Mar 3, 2026' } ] },
  { id: 'hometown', name: 'Hometown Bank', email: 'giving@hometownbank.example', last: 'Sep 1, 2026', total: '$36,000', gifts: 3, since: '2024', campaign: 'gala', byYear: [0, 0, 0, 12000, 12000, 12000], timeline: [
    { text: 'Gala sponsorship renewed, $12,000', kind: 'Gift', when: 'Sep 1, 2026' },
    { text: 'Thank-you letter sent', kind: 'Letter', when: 'Sep 2, 2026' } ] },
  { id: 'blake', name: 'Jordan Blake', email: 'jblake@example.com', last: 'Sep 22, 2026', total: '$50', gifts: 1, since: '2026', campaign: 'fall appeal', byYear: [0, 0, 0, 0, 0, 50], timeline: [
    { text: 'First gift, $50', kind: 'Gift', when: 'Sep 22, 2026' },
    { text: 'Welcome note drafted', kind: 'Task', when: 'Today' } ] },
];

export const initials = (name: string): string =>
  name
    .replace(/^The /, '')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export const matchesQuery = (donor: Donor, q: string): boolean => {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    donor.name.toLowerCase().includes(needle) ||
    donor.email.includes(needle) ||
    donor.campaign.includes(needle)
  );
};

export const eventMatches = (event: DonorEvent, filter: TimelineFilter): boolean =>
  filter === 'All' ||
  (filter === 'Gifts' && event.kind === 'Gift') ||
  (filter === 'Tasks' && event.kind === 'Task') ||
  (filter === 'Notes' && event.kind !== 'Gift' && event.kind !== 'Task');

export const PAST_LETTERS = [
  {
    to: 'To the Ortega family, Dec 2025',
    body: 'Your gift kept the Tuesday route running through the storm week. Forty-one families ate because of you, and I want you to know that plainly.',
  },
  {
    to: 'To Hometown Bank, Sep 2025',
    body: 'Thank you for standing with us again. I will send photos from the gala, and you are welcome at the kitchen any Thursday.',
  },
];

export const THANK_YOU_NOTE =
  'Dear Maria,\n\nYou doubled your gift this year, and I want to say plainly what that does: it keeps the Tuesday route running through October, and 41 families eat because of it.\n\nCome by the kitchen any Thursday. I would like you to see it.\n\nWith thanks,\nDana';
