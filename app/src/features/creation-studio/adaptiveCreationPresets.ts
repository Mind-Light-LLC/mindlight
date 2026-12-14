/**
 * Shared intent-first creation presets for Events, New Grant Applications, and
 * New Donor Emails so every workspace creation flow follows the same calm,
 * org-aware two-stage pattern as Campaigns. No em dashes.
 */

export type AdaptiveCreationDomain = 'event' | 'grant' | 'donor_email';

export interface AdaptiveIntentChoice {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
}

export interface AdaptiveCreationPreset {
  domain: AdaptiveCreationDomain;
  question: string;
  subtitle: string;
  choices: readonly AdaptiveIntentChoice[];
  defaultChoiceId: string;
}

export const ADAPTIVE_CREATION_PRESETS: Record<AdaptiveCreationDomain, AdaptiveCreationPreset> = {
  event: {
    domain: 'event',
    question: 'What kind of event are you setting up?',
    subtitle:
      'Pick the shape of the gathering and Phil will draft the title, summary, and setup from your org context.',
    defaultChoiceId: 'fundraiser',
    choices: [
      {
        id: 'fundraiser',
        title: 'Fundraiser or gala',
        subtitle: 'Ticketed dinner, auction, or community benefit with a giving link.',
        badge: 'Tickets + giving',
      },
      {
        id: 'community',
        title: 'Community or volunteer day',
        subtitle: 'Free RSVP gathering, packing shift, or neighborhood meetup.',
        badge: 'Free RSVP',
      },
      {
        id: 'workshop',
        title: 'Workshop or info session',
        subtitle: 'In-person or virtual briefing for families, partners, or board.',
        badge: 'Session',
      },
    ],
  },
  grant: {
    domain: 'grant',
    question: 'How are you starting this grant application?',
    subtitle:
      'Tell us the starting point so Phil pulls the right org memory, past narratives, and seasonal deadlines.',
    defaultChoiceId: 'new_rfp',
    choices: [
      {
        id: 'new_rfp',
        title: 'New RFP or NOFO',
        subtitle: 'Upload a funder PDF/Word packet to extract requirements and deadlines.',
        badge: 'Upload packet',
      },
      {
        id: 'renewal',
        title: 'Renew a past grant',
        subtitle: 'Carry forward last year narrative, outcomes, and updated budget.',
        badge: 'Reuse history',
      },
      {
        id: 'loi',
        title: 'Letter of Inquiry (LOI)',
        subtitle: 'Draft a short 1 to 2 page funder introduction grounded in your mission.',
        badge: 'Short pitch',
      },
    ],
  },
  donor_email: {
    domain: 'donor_email',
    question: 'What are you writing to donors about?',
    subtitle:
      'Choose the purpose and Phil will draft a plain-English email using recent updates and your org voice.',
    defaultChoiceId: 'appeal',
    choices: [
      {
        id: 'appeal',
        title: 'Campaign or giving appeal',
        subtitle: 'Share what a gift changes and link directly to your giving page.',
        badge: 'Fundraising link',
      },
      {
        id: 'impact',
        title: 'Impact update & thank-you',
        subtitle: 'Report back on real program outcomes with no ask attached.',
        badge: 'Stewardship',
      },
      {
        id: 'invite',
        title: 'Event invite or reminder',
        subtitle: 'Invite supporters to RSVP for an upcoming gathering or shift.',
        badge: 'RSVP',
      },
    ],
  },
};

export interface SynthesizedEventDraft {
  kind: string;
  title: string;
  description: string;
  provenance: string;
}

export function synthesizeEventDraft(
  choiceId: string,
  orgName?: string | null,
): SynthesizedEventDraft {
  const org = orgName?.trim() || 'Our Organization';
  const month = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(),
  );
  if (choiceId === 'community') {
    return {
      kind: 'volunteer',
      title: `${org} Community Packing & Neighbor Day`,
      description: `Join ${org} neighbors and volunteers for a hands-on morning supporting our active local programs. All supplies provided; bring a friend.`,
      provenance: `Drafted by Phil for ${org} (${month} seasonal window)`,
    };
  }
  if (choiceId === 'workshop') {
    return {
      kind: 'workshop',
      title: `${org} Community Impact Briefing`,
      description: `A 60-minute session sharing what ${org} delivered this quarter, upcoming program stages, and ways partners can plug in.`,
      provenance: `Drafted by Phil for ${org} (${month} seasonal window)`,
    };
  }
  return {
    kind: 'gala',
    title: `${org} Community Benefit Evening`,
    description: `An evening celebrating the families and partners behind ${org}, with 100% of ticket proceeds supporting our core community programs.`,
    provenance: `Drafted by Phil for ${org} (${month} seasonal window)`,
  };
}

export interface SynthesizedDonorEmailDraft {
  subject: string;
  body: string;
  provenance: string;
}

export function synthesizeDonorEmailDraft(
  choiceId: string,
  orgName?: string | null,
): SynthesizedDonorEmailDraft {
  const org = orgName?.trim() || 'our team';
  const month = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(),
  );
  if (choiceId === 'impact') {
    return {
      subject: `Thank you from ${org}: what you made possible`,
      body: `Hi {{first_name}},\n\nBecause of your support, ${org} kept our core community programs running strong this season. We wanted to share a quick update with zero ask attached, simply to say thank you for standing with our neighbors.\n\nWarmly,\nThe ${org} team`,
      provenance: `Drafted by Phil for ${org} (${month} stewardship update)`,
    };
  }
  if (choiceId === 'invite') {
    return {
      subject: `You are invited: join ${org} this month`,
      body: `Hi {{first_name}},\n\nWe would love to see you at our upcoming ${org} community gathering. Come meet the team, see what is next for our programs, and bring a friend.\n\nWarmly,\nThe ${org} team`,
      provenance: `Drafted by Phil for ${org} (${month} event invite)`,
    };
  }
  return {
    subject: `Help ${org} reach our goal this season`,
    body: `Hi {{first_name}},\n\nAs we head through ${month}, demand for our programs is rising. Every gift goes straight to serving local families, and you can give in under a minute through our campaign giving page.\n\nThank you for being part of ${org}.\n\nWarmly,\nThe ${org} team`,
    provenance: `Drafted by Phil for ${org} (${month} giving appeal)`,
  };
}
