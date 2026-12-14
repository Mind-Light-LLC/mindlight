import type { PhotoAttachmentSpec } from './IMessagePhotoBubble';
import type { AudienceRoleKey, StreamMessage } from './positionPersonasData';

export interface ExtendedStreamMessage extends StreamMessage {
  readTime?: string;
  photo?: PhotoAttachmentSpec;
}

export const FOLLOW_UP_MESSAGES_BY_ROLE: Record<
  AudienceRoleKey,
  ReadonlyArray<ExtendedStreamMessage>
> = {
  staff: [
    {
      id: 's-photo',
      from: 'user',
      text: 'Just snapped the produce invoice from the loading bay too.',
      readTime: 'Read 9:42 AM',
      tapback: '👍',
      photo: {
        badge: 'PHOTO · INVOICE',
        title: 'Bay Area Fresh Produce #0418',
        detail: '$4,850 · Approved for Grant #G-104',
        accentFrom: '#292524',
        accentTo: '#14532d',
        imageSrc: '/images/landing-sample-invoice.jpg',
      },
    },
    {
      id: 's-fu1',
      from: 'phil',
      text: 'Got the photo! Matched it to Alameda MLF-014 Clause §3 and attached it right to the bill in Finances.',
    },
    {
      id: 's-fu2',
      from: 'user',
      text: 'Can you also follow up with Maya if we need more rice before Saturday?',
      readTime: 'Read 9:43 AM',
      tapback: '❤️',
    },
    {
      id: 's-fu3',
      from: 'phil',
      text: 'Already checked. Jasmine rice is at 2 days of stock, so I staged a $380 reorder on your Home screen for your OK.',
    },
  ],
  board: [
    {
      id: 'b-photo',
      from: 'user',
      text: 'Here is the slide draft I am putting in the committee deck.',
      readTime: 'Read 9:42 AM',
      tapback: '👍',
      photo: {
        badge: 'PHOTO · BOARD SLIDE',
        title: 'Q4 Runway & 990 Summary',
        detail: '$218.4K Cash · 6.4 mo · 88.8% Program',
        accentFrom: '#064e3b',
        accentTo: '#0f172a',
      },
    },
    {
      id: 'b-fu1',
      from: 'phil',
      text: 'Every number on that slide ties out to Plaid and your signed FY25 Form 990 with zero exceptions.',
    },
    {
      id: 'b-fu2',
      from: 'user',
      text: 'Great, remind me right before Thursday’s vote on the CA Youth resolution.',
      readTime: 'Read 9:44 AM',
      tapback: '❤️',
    },
    {
      id: 'b-fu3',
      from: 'phil',
      text: 'You got it. I will text you the 1-page resolution summary Thursday morning at 8:30 AM.',
    },
  ],
  foundations: [
    {
      id: 'f-photo',
      from: 'user',
      text: 'Stopping by Oak Street Bay A right now. Snapped the morning pantry line!',
      readTime: 'Read 9:42 AM',
      tapback: '❤️',
      photo: {
        badge: 'PHOTO · SITE VISIT',
        title: 'Oak Street Bay A Distribution',
        detail: '142 Households · 95% of Q3 Goal',
        accentFrom: '#3b0764',
        accentTo: '#1e1b4b',
      },
    },
    {
      id: 'f-fu1',
      from: 'phil',
      text: 'Logged that site visit photo directly into Oak Street’s Q3 Citation Trail alongside their 19 verified ledger proofs.',
    },
    {
      id: 'f-fu2',
      from: 'user',
      text: 'Follow up with me Monday to release the Q4 tranche if AB 488 is still green.',
      readTime: 'Read 9:44 AM',
      tapback: '👍',
    },
    {
      id: 'f-fu3',
      from: 'phil',
      text: 'Scheduled for Monday 9 AM! CA AB 488 and IRS Pub 78 are both verified Current today.',
    },
  ],
  corporate: [
    {
      id: 'c-photo',
      from: 'user',
      text: 'Our 15-person volunteer crew just wrapped box packing at Bay B!',
      readTime: 'Read 9:42 AM',
      tapback: '❤️',
      photo: {
        badge: 'PHOTO · TEAM SHIFT',
        title: 'Acme Cloud Saturday Crew',
        detail: '15 Employees · 80 Senior Boxes Packed',
        accentFrom: '#7c2d12',
        accentTo: '#1c1917',
      },
    },
    {
      id: 'c-fu1',
      from: 'phil',
      text: 'Awesome shot! Added it to your Q4 ESG Impact Packet and logged all 15 verified employee hours.',
    },
    {
      id: 'c-fu2',
      from: 'user',
      text: 'Can you follow up once Marcus’s $2,500 team match clears?',
      readTime: 'Read 9:44 AM',
      tapback: '👍',
    },
    {
      id: 'c-fu3',
      from: 'phil',
      text: 'Will do. CA AB 488 passed and your $2,500 match is staged in Matching Grants for 1-tap release.',
    },
  ],
  donors_volunteers: [
    {
      id: 'dv-photo',
      from: 'user',
      text: 'Just finished packing the morning senior route boxes!',
      readTime: 'Read 9:42 AM',
      tapback: '❤️',
      photo: {
        badge: 'PHOTO · PANTRY SHIFT',
        title: 'Bay B Senior Route Boxes',
        detail: '80 Fresh Produce Boxes · Sat 8:30 AM',
        accentFrom: '#0c4a6e',
        accentTo: '#0f172a',
      },
    },
    {
      id: 'dv-fu1',
      from: 'phil',
      text: 'Thank you! Your 38th verified volunteer hour is logged, and your Apple Wallet pass is updated.',
    },
    {
      id: 'dv-fu2',
      from: 'user',
      text: 'Follow up with me next Wednesday if they need extra hands for Reading Lab.',
      readTime: 'Read 9:44 AM',
      tapback: '👍',
    },
    {
      id: 'dv-fu3',
      from: 'phil',
      text: 'Will text you Wednesday afternoon. 4 mentor spots are open for Thursday at 3:30 PM.',
    },
  ],
  beneficiaries: [
    {
      id: 'bn-photo',
      from: 'user',
      text: 'Here is a photo of this month’s winter utility bill for the credit.',
      readTime: 'Read 9:42 AM',
      tapback: '👍',
      photo: {
        badge: 'PHOTO · PRIVATE DOC',
        title: 'PG&E Winter Utility Bill',
        detail: 'Encrypted · Visible to Caseworker Only',
        accentFrom: '#134e4a',
        accentTo: '#0f172a',
      },
    },
    {
      id: 'bn-fu1',
      from: 'phil',
      text: 'Received safely and locked to your private household vault. Your $280 winter energy credit is approved!',
    },
    {
      id: 'bn-fu2',
      from: 'user',
      text: 'Can you follow up Friday evening to remind me about Bay A pickup?',
      readTime: 'Read 9:44 AM',
      tapback: '❤️',
    },
    {
      id: 'bn-fu3',
      from: 'phil',
      text: 'I will text you Friday at 6 PM with your Saturday 9:00 AM Bay A Apple Wallet pass ready to tap.',
    },
  ],
};
