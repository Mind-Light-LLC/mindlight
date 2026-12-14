/**
 * Fallback FAQ content — the source of truth when Sanity has no published FAQ.
 *
 * Shared by:
 *   - FAQPage (rendered accordion)
 *   - PageMeta (schema.org FAQPage JSON-LD `mainEntity`)
 *
 * Keeping one copy means the answers AI engines ingest match what visitors read.
 */

export interface FaqQuestion {
  question: string;
  answer: string;
}

export interface FaqCategory {
  title: string;
  questions: FaqQuestion[];
}

export const FAQ_FALLBACK_CATEGORIES: FaqCategory[] = [
  {
    title: 'General',
    questions: [
      {
        question: 'What is Mind Light?',
        answer:
          'Mind Light is a unified infrastructure layer for the philanthropy sector. We provide the data, intelligence, and visibility required to turn good intentions into measurable results. Our platform includes a nonprofit operating system, a Discovery Map, AI-powered agents, payment handling, and more - all designed specifically for nonprofits and donors.',
      },
      {
        question: 'Who is Mind Light built for?',
        answer:
          'Mind Light serves two audiences: institutional organizations (nonprofits, universities, museums, religious centers, foundations) that need modern operational tools, and donors/grantmakers who need better ways to discover, evaluate, and support those organizations.',
      },
      {
        question: 'Is Mind Light free to use?',
        answer:
          'Mind Light offers tiered pricing. Our Discovery Map is free for donors. Nonprofits can start with a free tier that includes core workspace features and map presence. Premium features like Phil AI, campaign management, and advanced analytics are available on paid plans. We charge 0% platform fees on donations - payment processing fees are passed through at cost from Stripe.',
      },
      {
        question: 'How is Mind Light different from other nonprofit software?',
        answer:
          'Unlike legacy tools that are isolated databases, Mind Light is a connected intelligence layer. Your workspace data flows into our Discovery Map, our AI agent Phil can reason across it, and donors can discover your organization automatically. We also build natively with modern technology - no 15-year-old Java codebases here.',
      },
    ],
  },
  {
    title: 'Data & Privacy',
    questions: [
      {
        question: 'Where does your nonprofit data come from?',
        answer:
          'We index publicly available data from the IRS (Form 990 filings), state charity registries, and organizational websites. Verified nonprofits can claim their profiles and enrich them with additional information, programs, and impact metrics. All data sources are documented on our Our Data page.',
      },
      {
        question: 'How do you handle data privacy?',
        answer:
          'We follow privacy-first principles. Nonprofits control what information is public on the Discovery Map. We do not sell donor data or use it for advertising. We share it with the service providers that run the product, which our Privacy Policy names, and with services your team chooses to connect. We use encryption, isolated data namespaces, and role-based access controls. See our Security page for full details.',
      },
      {
        question: 'Can I export my data?',
        answer:
          'Yes. You own your data. You can export your full workspace dataset, donor records, campaign history, and financial reports at any time in standard formats (CSV, JSON). No lock-in, ever.',
      },
    ],
  },
  {
    title: 'AI & Technology',
    questions: [
      {
        question: 'What is Phil?',
        answer:
          'Phil is our autonomous AI agent. Phil can write grant proposals, score donor prospects, suggest fundraising strategies, generate board reports, and answer operational questions about your organization. Phil operates under our AI Governance framework with full audit logging and human-in-the-loop verification protocols.',
      },
      {
        question: 'Is the AI trustworthy?',
        answer:
          'We take AI governance seriously. Every action Phil takes is logged in an immutable audit trail. Phil explains its reasoning for every recommendation. Human approval is required for consequential actions. You can read our full position on our Why Trust Us page.',
      },
      {
        question: 'What integrations do you support?',
        answer:
          'We offer native integrations with Salesforce, QuickBooks, Stripe, Mailchimp, Slack, HubSpot, Eventbrite, Google Workspace, and more. We also support custom webhooks. Visit our Integrations page to learn more.',
      },
    ],
  },
  {
    title: 'Getting Started',
    questions: [
      {
        question: 'How do I connect my organization?',
        answer:
          'Sign in at mindlight.studio, start workspace setup, and search for your organization on the Discovery Map (or add it manually). We pre-fill public data where we can; you finish profile and team settings in the dashboard.',
      },
      {
        question: 'How long does onboarding take?',
        answer:
          'Most organizations are up and running within 24 hours. Connecting your org and basic workspace setup usually takes about 10 minutes. Importing historical data, connecting integrations, and configuring your workspace can be done gradually at your own pace.',
      },
      {
        question: 'Do you offer demos?',
        answer:
          'Yes. Request a demo on our site and we will schedule a walkthrough of how Mind Light fits your organization: product areas, security, and rollout options.',
      },
    ],
  },
];

/** Flattens categories into a single Q&A list (used for FAQPage JSON-LD). */
export function flattenFaq(categories: FaqCategory[] = FAQ_FALLBACK_CATEGORIES): FaqQuestion[] {
  return categories.flatMap((c) => c.questions);
}
