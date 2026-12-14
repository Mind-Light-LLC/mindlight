import type { AudienceRoleKey } from './positionPersonasData';

export interface PhilQuickReply {
  id: string;
  prompt: string;
  answer: string;
  citations: readonly string[];
}

export const PHIL_QUICK_REPLIES_BY_ROLE: Record<AudienceRoleKey, readonly PhilQuickReply[]> = {
  donors_volunteers: [
    {
      id: 'dv-volunteer',
      prompt: 'Where can I volunteer this Saturday?',
      answer:
        'Two verified local shifts are open near Oakland: Oak Street Food Pantry (Sat 8:30 AM, 2 family sorting spots left) and East Bay Reading Lab (Thu 3:30 PM, 4 mentor spots). You can hold a spot now and scan in with Apple Wallet.',
      citations: ['Oak St. Shift Roster', 'CA AB 488 Verified'],
    },
    {
      id: 'dv-donate',
      prompt: 'Which local nonprofits can I donate to?',
      answer:
        'Three CA AB 488 verified 501(c)(3)s are active nearby: Oak Street Community Center (88.8% direct programs, 1:1 employer match eligible), East Bay Youth Literacy, and Bay Area Food Recovery. Every gift issues an instant IRS receipt.',
      citations: ['IRS Pub 78 Active', 'FY25 Form 990 Part IX'],
    },
    {
      id: 'dv-signup',
      prompt: 'Can I sign up today?',
      answer:
        'Yes. Click Get started to create a free supporter profile, claim local volunteer shifts, add your live Apple Wallet pass, and track 501(c)(3) tax receipts in one place.',
      citations: ['Mind Light Supporter Access'],
    },
  ],
  beneficiaries: [
    {
      id: 'bn-local',
      prompt: 'What benefits are available near me?',
      answer:
        'In Oakland (94607), three local programs are open right now: Oak Street Weekly Food Pantry (Sat 9:00 AM, Bay A), Winter Utility Assistance (up to $280 credit, applications open), and After-School Reading Lab (6 open student spots).',
      citations: ['Oak St. Benefits Directory', 'Live Capacity Feed'],
    },
    {
      id: 'bn-signup',
      prompt: 'Can I sign up and use Mind Light today?',
      answer:
        'Yes. You can sign up for free through Get started or at Oak Street Community Center. Once verified, Phil texts you pickup times in iMessage and sends a private Apple Wallet pass for fast express check-in.',
      citations: ['Community Member Onboarding', 'Private Wallet Pass'],
    },
    {
      id: 'bn-privacy',
      prompt: 'Is my household record kept private?',
      answer:
        'Yes. Your name, household size, and utility credit approvals are strictly private to you and your assigned caseworker. Donors and foundations only see anonymized community totals.',
      citations: ['Household Privacy Lock'],
    },
  ],
  staff: [
    {
      id: 'st-queue',
      prompt: 'What needs my sign-off today?',
      answer:
        'Two items wait on you: East Bay Produce invoice #4812 ($1,840, coded to Alameda MLF-014 §3) and the CA Youth & Family Center ($125K) grant narrative due Dec 17.',
      citations: ['QuickBooks Bills', 'CA Youth NOFO'],
    },
    {
      id: 'st-cash',
      prompt: 'How much unrestricted cash do we have?',
      answer:
        'Operating cash is $218,400 (6.4 months runway), with $84,400 in restricted grant pools held cleanly separate across 3 active awards.',
      citations: ['Plaid Operating #401', 'QuickBooks Classes 01-03'],
    },
  ],
  board: [
    {
      id: 'bd-runway',
      prompt: 'Check operating runway and 990 ratio',
      answer:
        'Unrestricted cash is $218,400 (6.4 months runway) with $84,400 restricted and 0 disallowed charges. FY25 Form 990 Part IX shows 88.8% direct programs and 11.2% admin.',
      citations: ['Plaid Operating #401', 'FY25 Form 990 Part IX'],
    },
  ],
  foundations: [
    {
      id: 'fn-oak',
      prompt: 'Check Oak Street Q3 compliance',
      answer:
        'Oak Street is at 95% of its Q3 pantry goal (142 of 150 households/wk) with $18,400 left on Alameda MLF-014, 0 disallowed charges, and current CA AB 488 standing.',
      citations: ['Alameda MLF-014 §3', 'CA AB 488 Registry'],
    },
  ],
  corporate: [
    {
      id: 'cp-match',
      prompt: 'Check Q4 match pool and AB 488',
      answer:
        '$34,500 of your $50,000 Q4 matching pool is deployed ($15,500 left), 184 employee volunteer hours are verified, and all 6 partner nonprofits pass CA AB 488.',
      citations: ['CSR Match Ledger', 'CA AB 488 Registry'],
    },
  ],
};

export function resolvePhilWorkspaceReply(
  role: AudienceRoleKey,
  rawQuery: string,
  fallback: { answer: string; citations: readonly string[] },
): { answer: string; citations: readonly string[] } {
  const q = rawQuery.trim().toLowerCase();
  const options = PHIL_QUICK_REPLIES_BY_ROLE[role] ?? [];
  if (!q) return options[0] ?? fallback;

  const matched = options.find((opt) => {
    const p = opt.prompt.toLowerCase();
    if (p === q) return true;
    if (q.includes('volunteer') || q.includes('shift') || q.includes('saturday')) {
      return opt.id.includes('volunteer');
    }
    if (q.includes('donate') || q.includes('nonprofit') || q.includes('give')) {
      return opt.id.includes('donate');
    }
    if (
      q.includes('benefit') ||
      q.includes('food') ||
      q.includes('utility') ||
      q.includes('area')
    ) {
      return opt.id.includes('local');
    }
    if (q.includes('sign up') || q.includes('signup') || q.includes('join') || q.includes('how')) {
      return opt.id.includes('signup');
    }
    if (q.includes('privat')) return opt.id.includes('privacy');
    return false;
  });

  return matched ?? options[0] ?? fallback;
}
