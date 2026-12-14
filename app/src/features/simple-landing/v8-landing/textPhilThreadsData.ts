export type PhilRoleKey = 'volunteer' | 'board' | 'donor' | 'director';
export type PhilTextChannel = 'sms' | 'imessage';

export interface PhilIMessageTurn {
  from: 'user' | 'phil';
  text: string;
  tapback?: '👍' | '❤️';
}

export interface PhilIMessageScenario {
  channel: PhilTextChannel;
  hasPhoto: boolean;
  turns: [PhilIMessageTurn, PhilIMessageTurn, PhilIMessageTurn, PhilIMessageTurn];
  followUp: string;
}

export interface PhilRoleCardSpec {
  key: PhilRoleKey;
  eyebrow: string;
  title: string;
  body: string;
  senderBadge: string;
  threads: [PhilIMessageScenario, PhilIMessageScenario];
}

export const PHIL_ROLE_CARDS: ReadonlyArray<PhilRoleCardSpec> = [
  {
    key: 'volunteer',
    eyebrow: 'Volunteers',
    title: 'Shifts, route sheets, and field intake',
    body: 'Check into weekend shifts, pull live delivery routes, snap photos of incoming pantry crates or event supplies from any phone, and log attendance or cold-storage checks straight into your program cards without seeing confidential client records.',
    senderBadge: 'Maya Lin · Volunteer',
    threads: [
      {
        channel: 'sms',
        hasPhoto: true,
        turns: [
          {
            from: 'user',
            text: 'Morning delivery just rolled into Oak St. Food Pantry: 6 green produce crates, 18 bread loaves, and 4 boxes of pasta & canned goods.',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Logged +6 produce crates, +18 bread loaves, and +4 dry-goods boxes to Oak St. Pantry Inventory. Did the 12 milk crates from Clover Dairy arrive on this truck too?',
          },
          {
            from: 'user',
            text: 'Only 8 dairy crates came in today, and walk-in cooler is holding at 37°F.',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Updated Dairy to +8 crates (marked 4 short on PO #209 for your coordinator) and logged 37°F to the Cold-Storage Safety log. Pantry stock is now 86%.',
          },
        ],
        followUp:
          'Let me know when the afternoon fruit pallets arrive and I will add them right to today’s count.',
      },
      {
        channel: 'imessage',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Hey Phil, how many senior meal boxes are packed for tomorrow’s Oak & 14th route?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: '62 senior meal boxes are packed and tagged in Bay B. We need 18 more before 8:30 AM Saturday to hit the 80-household route.',
          },
          {
            from: 'user',
            text: 'Got it, packing the remaining 18 boxes right now with Carlos.',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Staged +18 boxes to Saturday Route (80 / 80 ready) and texted your route lead.',
          },
        ],
        followUp: 'Route sheet is ready whenever you need it tomorrow morning.',
      },
    ],
  },
  {
    key: 'board',
    eyebrow: 'Board members',
    title: 'Cash posture, grant balances, and board packets',
    body: 'Review live unrestricted cash, restricted grant drawdowns, functional expense ratios, and Form 990 or state registry standing before a committee meeting, with every answer cited directly to your accounting and award records.',
    senderBadge: 'David Park · Board Treasurer',
    threads: [
      {
        channel: 'imessage',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Heading into finance committee in 10 mins. What is our unrestricted cash vs restricted grant balance today?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Unrestricted operating cash is $184,400 (5.4 months runway) [Plaid + QuickBooks]. Restricted awards hold $226,100 across 3 grants [Award MLF-014 §3].',
          },
          {
            from: 'user',
            text: 'How much of the Alameda Nutrition grant is left to draw down before Q4 closes?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: '$82,400 remains in Direct Pantry Meals with 0 disallowed charges, and the Q4 report is due Jan 12 [QuickBooks Class 02 + Submittable].',
          },
        ],
        followUp:
          'Want me to text over the 1-page restricted cash summary before your meeting starts?',
      },
      {
        channel: 'sms',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Did our signed FY25 Form 990 and California AB 488 renewal get indexed yet?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Yes: FY2025_Form_990_Signed.pdf is indexed with 19 citations, and California Registry / AB 488 status verified Current this morning.',
          },
          {
            from: 'user',
            text: 'Send me the 1-line admin ratio from Part IX for the board slide.',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'FY25 management & general expenses were 11.2% of total functional expenses, with 88.8% in direct programs [FY25 Form 990 Part IX, Line 25].',
          },
        ],
        followUp: 'All 3 compliance renewals are green through November.',
      },
    ],
  },
  {
    key: 'donor',
    eyebrow: 'Donors & supporters',
    title: 'Tax receipts, matching gifts, and program impact',
    body: 'Request instant 501(c)(3) tax acknowledgments, look up EIN and legal charity details for corporate matching-gift portals, follow quarterly program milestones, and claim open family volunteer shifts in seconds.',
    senderBadge: 'Elena Vance · Supporter',
    threads: [
      {
        channel: 'sms',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Hi Phil, could you resend my May tax receipt for our CPA?',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Just emailed your 501(c)(3) receipt for Gift #4821 ($5,000 via Every.org, May 12) to elena@vancefamily.org.',
          },
          {
            from: 'user',
            text: 'Thank you! How is the Oak St. Food Pantry doing this quarter, and can we join a Saturday shift?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Your support helped Oak St. Pantry serve 142 local households/week (95% of goal). 3 family sorting spots are open next Saturday at 9 AM; I held 2 for your coordinator to confirm.',
          },
        ],
        followUp: 'Reply anytime if you want parking details for Oak St. Pantry.',
      },
      {
        channel: 'imessage',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'What EIN and legal name should I enter on our company matching-gift portal?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Legal name: Bright Harbor Youth Initiative · EIN: 95-4812044 (501(c)(3) public charity).',
          },
          {
            from: 'user',
            text: 'Submitted a $5,000 match request toward Oak St. Food Pantry!',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Logged your $5,000 expected match pledge to Oak St. Pantry so our development lead can reconcile disbursement when it arrives.',
          },
        ],
        followUp: 'Thank you again for supporting Oak St. Pantry!',
      },
    ],
  },
  {
    key: 'director',
    eyebrow: 'Directors & staff',
    title: 'Approvals, grant drafts, and daily operations',
    body: 'Review and sign off on staged invoices and grant budgets between site visits, ask Phil to draft funder updates from live program numbers, assign follow-ups across rooms, and keep human sign-off on every external action.',
    senderBadge: 'Christina Alvarez · Executive Director',
    threads: [
      {
        channel: 'imessage',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Between site visits. What is waiting on my sign-off before 5pm?',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Two items: 1) East Bay Foods $1,420 invoice matched to Oak St. Pantry Direct Meals, and 2) CA Youth Stability ($100K) budget narrative due in 14 days.',
          },
          {
            from: 'user',
            text: 'Approve the East Bay Foods $1,420 match and pin the grant narrative to Home for tonight.',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Approved East Bay Foods ($1,420 -> Direct Meals, locked to audit_logs #1285) and pinned CA Youth Stability to the top of your Home grid.',
          },
        ],
        followUp: 'Nothing else needs your signature before 5pm.',
      },
      {
        channel: 'sms',
        hasPhoto: false,
        turns: [
          {
            from: 'user',
            text: 'Draft a 2-sentence pantry update for our Alameda program officer from this week’s numbers.',
            tapback: '👍',
          },
          {
            from: 'phil',
            text: 'Draft: "This week Oak St. Pantry served 142 of 150 enrolled households (95% of goal) and checked in 36 fresh produce, bread, and dairy units, keeping cold stock at 86%."',
          },
          {
            from: 'user',
            text: 'Stage that in Grants so I can send it from my desk at 4pm.',
            tapback: '❤️',
          },
          {
            from: 'phil',
            text: 'Staged in Grants -> Alameda MLF-014 with 3 source citations attached. Nothing is sent externally until you hit Send.',
          },
        ],
        followUp:
          'I attached the Q3 pantry intake table to the draft so you can review both together.',
      },
    ],
  },
];
