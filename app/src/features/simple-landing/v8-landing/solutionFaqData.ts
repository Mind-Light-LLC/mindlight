import type { SolutionSlug } from './solutionLandingPageData';

export interface SolutionFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const SOLUTION_FAQS: Record<SolutionSlug, readonly SolutionFaqItem[]> = {
  nonprofits: [
    {
      id: 'np-approvals',
      question: 'What approval and oversight controls does Mind Light give nonprofit leaders?',
      answer:
        'Phil drafts grant narratives, donor thank-yous, board packets, and event updates, then pauses before anything goes out. Your Executive Director, Treasurer, or named program lead reviews the exact draft and source citations before approving.',
    },
    {
      id: 'np-general-ai',
      question: 'How is Mind Light different from general-purpose AI tools like ChatGPT?',
      answer:
        'General AI tools guess from blank prompts and cannot see your books, restricted funds, or past grants. Mind Light works directly from your verified QuickBooks ledger, Form 990 history, donor records, and program logs, so every number links straight back to its receipt.',
    },
    {
      id: 'np-existing-tools',
      question: 'Do we have to replace QuickBooks, Bloomerang, or our existing spreadsheets?',
      answer:
        'No. Mind Light connects read-only to the tools your team already relies on, including QuickBooks, Plaid, Mailchimp, Google Drive, and major donor CRMs. You keep your existing systems while Phil brings everything into one shared workspace.',
    },
    {
      id: 'np-privacy',
      question: 'How does Mind Light protect client stories, donor lists, and bank records?',
      answer:
        'Your organization owns its data outright and it is never used to train outside AI models. Role-based access ensures volunteers, board members, and staff only see the records that belong to their role, and Phil automatically refuses unauthorized requests.',
    },
    {
      id: 'np-restricted-funds',
      question: 'Can Mind Light track restricted grants and prevent accidental overspending?',
      answer:
        'Yes. Mind Light separates restricted grant classes from general operating funds automatically, flags any expense that could cross a restriction boundary, and keeps your 990 functional expense ratios ready for your auditor and board.',
    },
    {
      id: 'np-pricing',
      question: 'How does pricing work for small and mid-sized nonprofits?',
      answer:
        'Standard is free forever for small community teams getting organized, with affordable organization plans as your staff and grant portfolio grow. There are no per-seat surprises or extra fees for built-in security and audit history.',
    },
  ],
  funders: [
    {
      id: 'fn-verification',
      question: 'How does Mind Light verify grantee milestones without adding reporting burden?',
      answer:
        'Grantees already track attendance, receipts, and program outcomes in their own workspace. When they choose to share a milestone update, Mind Light delivers verified totals and linked proof without forcing staff to copy data into separate spreadsheets.',
    },
    {
      id: 'fn-privacy',
      question: 'Does a foundation ever see private client or beneficiary details?',
      answer:
        'Never. Grantees control exactly what is shared upward. Foundations receive verified outcome counts, budget drawdowns, and compliance status while personal client records and sensitive donor lists remain strictly private inside the nonprofit.',
    },
    {
      id: 'fn-existing-gms',
      question: 'Can Mind Light work alongside Fluxx, Submittable, or Blackbaud Grantmaking?',
      answer:
        'Yes. Mind Light complements existing grant management portals by preparing clean milestone summaries, IRS and state standing checks, and docket packets that drop straight into your board review workflow.',
    },
    {
      id: 'fn-tranches',
      question: 'How are tranche disbursements and renewal sign-offs governed?',
      answer:
        'Phil checks IRS standing, milestone completion, and restricted balance rules, then stages the disbursement summary for your Program Officer and Finance Lead. No wire or award letter moves without explicit human approval.',
    },
    {
      id: 'fn-dockets',
      question: 'Can Phil prepare board dockets across an entire multi-year grant portfolio?',
      answer:
        'Yes. Phil synthesizes active grants, site-visit notes, budget variance, and upcoming renewals into one cited board packet, so program officers spend time with grantees instead of formatting slide decks.',
    },
    {
      id: 'fn-onboarding',
      question: 'How quickly can a community foundation or corporate CSR team get started?',
      answer:
        'Most foundations launch their first cohort in under two weeks. You can start with a single grant program or docketing cycle and expand across your full portfolio at your own pace.',
    },
  ],
  communities: [
    {
      id: 'cm-no-app',
      question: 'Do neighbors, donors, or volunteers need to download an app to participate?',
      answer:
        'No. Everything works right inside iMessage, SMS, and Apple Wallet. Neighbors can RSVP for a pantry or clinic, volunteers can confirm shifts, and donors can give via Every.org without creating another password.',
    },
    {
      id: 'cm-donations',
      question: 'How do donations and tax receipts work through Text Phil?',
      answer:
        'Donations process securely through Every.org directly to the verified 501(c)(3) nonprofit. Donors receive an instant 501(c)(3) tax receipt right in their thread and can track how their gift supports local programs.',
    },
    {
      id: 'cm-wallet',
      question: 'What are Apple Wallet passes used for in Mind Light?',
      answer:
        'Organizations issue digital passes for community events, volunteer shifts, and recurring pantry or clinic pick-ups. Passes update live if times or locations change and make check-in effortless at the door.',
    },
    {
      id: 'cm-privacy',
      question: 'Is my phone number or personal information shared with other organizations?',
      answer:
        'No. Your number is used only to connect you with the specific community organizations you choose to engage with. You can opt out or pause updates with a single text at any time.',
    },
    {
      id: 'cm-languages',
      question: 'Can families interact with Phil in their preferred language?',
      answer:
        'Yes. Phil responds clearly in the language a neighbor texts in, helping community centers share event schedules, resource hours, and shift reminders without language barriers.',
    },
    {
      id: 'cm-cost',
      question: 'Is Mind Light free for donors, volunteers, and community members?',
      answer:
        'Yes, always. Donors, volunteers, and beneficiaries never pay a fee to text Phil, claim an event pass, track volunteer hours, or receive tax receipts.',
    },
  ],
};
