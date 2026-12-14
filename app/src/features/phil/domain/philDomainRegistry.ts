import { DASHBOARD_TAB_ACCENTS } from '../shell/navigation';
import type { PhilIntakeFormV1 } from '../types';
import { buildEventPhilDefaultIntake } from './defaultIntakes/eventIntake';
import {
  buildDonorPhilDefaultIntake,
  buildFinancePhilDefaultIntake,
} from './philDomainRegistryMoneyIntakes';

export type PhilDomainKey =
  | 'event'
  | 'campaign'
  | 'program'
  | 'grant'
  | 'marketing'
  | 'donor'
  | 'team'
  | 'volunteer'
  | 'finance';

export type PhilDomainRegistryEntry = {
  domainKey: PhilDomainKey;
  /** Top-level dashboard tab to badge / navigate. */
  modeKey: string;
  assistantAction: string;
  /** Keys used in `assistantActions` audit / ASSISTANT_NAMES (e.g. `events`, not `event`). */
  assistantAuditKey: string;
  /** Short label in card chrome. */
  label: string;
  /** CTA when nudging the user to the workspace record. */
  finishHint: string;
  accent: string;
  buildDefaultIntake: () => PhilIntakeFormV1;
};

const accent = (modeKey: string) => DASHBOARD_TAB_ACCENTS[modeKey] ?? DASHBOARD_TAB_ACCENTS.phil;

const DOMAIN_REGISTRY: Record<PhilDomainKey, PhilDomainRegistryEntry> = {
  event: {
    domainKey: 'event',
    modeKey: 'events',
    assistantAction: 'event-create',
    assistantAuditKey: 'events',
    label: 'Event',
    finishHint: 'Open Events to refine the public page, imagery, and schedule.',
    accent: accent('events'),
    buildDefaultIntake: buildEventPhilDefaultIntake,
  },
  campaign: {
    domainKey: 'campaign',
    modeKey: 'campaigns',
    assistantAction: 'campaign-create',
    assistantAuditKey: 'campaigns',
    label: 'Campaign',
    finishHint: 'Open Campaigns to adjust goal, dates, and assets.',
    accent: accent('campaigns'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'campaign',
      modeKey: 'campaigns',
      assistantAction: 'campaign-create',
      assistantAuditKey: 'campaigns',
      title: 'Draft a campaign',
      intro:
        'We will create a **draft campaign** and send it through your org’s approval route when one is required. The card mirrors the **clarifying pass**: name or main goal, audience, dates, and dollar target.',
      fields: [
        {
          id: 'name',
          label: 'Campaign name or main goal',
          kind: 'text',
          placeholder: 'e.g. Summer youth program drive — $10,000',
        },
        {
          id: 'targetAudience',
          label: 'Primary audience',
          kind: 'textarea',
          placeholder: 'e.g. Lapsed donors, local families, peer-to-peer fundraisers',
          rows: 2,
        },
        {
          id: 'startDate',
          label: 'Desired start date',
          kind: 'date',
        },
        {
          id: 'endDate',
          label: 'Desired end date',
          kind: 'date',
        },
        {
          id: 'goal',
          label: 'Fundraising target (USD)',
          kind: 'currency',
          placeholder: '10000',
        },
      ],
    }),
  },
  program: {
    domainKey: 'program',
    modeKey: 'programs',
    assistantAction: 'program-create',
    assistantAuditKey: 'programs',
    label: 'Program',
    finishHint: 'Open Programs to add outcomes and link campaigns.',
    accent: accent('programs'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'program',
      modeKey: 'programs',
      assistantAction: 'program-create',
      assistantAuditKey: 'programs',
      title: 'Draft a program',
      intro:
        'Programs are how Mind Light tracks **ongoing mission work** (education cohorts, clinics, arts residencies, etc.). Campaigns are time-bound pushes; programs are what you run month to month.\n\nWith connected data, outcomes and budgets stay tied to each program.\n\nWe add a **draft** here so your team can approve before it appears in Programs.',
      fields: [
        { id: 'name', label: 'Program name', kind: 'text', placeholder: 'Youth media lab' },
        {
          id: 'description',
          label: 'Description',
          kind: 'textarea',
          placeholder: 'What does this program deliver?',
          rows: 3,
        },
      ],
    }),
  },
  grant: {
    domainKey: 'grant',
    modeKey: 'grants',
    assistantAction: 'grant-create',
    assistantAuditKey: 'grants',
    label: 'Grant',
    finishHint: 'Open Grant Management to complete requirements and documents.',
    accent: accent('grants'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'grant',
      modeKey: 'grants',
      assistantAction: 'grant-create',
      assistantAuditKey: 'grants',
      title: 'Add a grant opportunity',
      intro:
        'We will add this to your **pipeline** as a draft so your team can align on requirements before you apply.',
      fields: [
        {
          id: 'funder',
          label: 'Funder / foundation',
          kind: 'text',
          placeholder: 'ACME Foundation',
        },
        { id: 'name', label: 'Grant title', kind: 'text', placeholder: 'General operating' },
        { id: 'amount', label: 'Amount requested (USD)', kind: 'number', placeholder: '25000' },
        { id: 'deadline', label: 'Deadline (optional YYYY-MM-DD)', kind: 'date' },
      ],
    }),
  },
  /** Newsletter / growth asks share the Campaigns workspace surface. */
  marketing: {
    domainKey: 'marketing',
    modeKey: 'campaigns',
    assistantAction: 'campaign-create',
    assistantAuditKey: 'campaigns',
    label: 'Marketing',
    finishHint: 'Open Campaigns to wire creative, email, and ads.',
    accent: accent('marketing'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'marketing',
      modeKey: 'campaigns',
      assistantAction: 'campaign-create',
      assistantAuditKey: 'campaigns',
      title: 'Draft a marketing or newsletter push',
      intro:
        'We file this as a **campaign** draft so you can finish creative, audiences, and schedule in Campaigns.',
      fields: [
        { id: 'name', label: 'Name', kind: 'text', placeholder: 'April newsletter & social burst' },
        {
          id: 'goal',
          label: 'Target raise or reach goal (number)',
          kind: 'number',
          placeholder: '5000',
        },
        {
          id: 'campaignType',
          label: 'Type',
          kind: 'text',
          placeholder: 'membership or awareness',
        },
      ],
    }),
  },
  donor: {
    domainKey: 'donor',
    modeKey: 'donors',
    assistantAction: 'donor-add',
    assistantAuditKey: 'donors',
    label: 'Donor',
    finishHint: 'Open Donors to verify history and segmentation.',
    accent: accent('donors'),
    buildDefaultIntake: buildDonorPhilDefaultIntake,
  },
  team: {
    domainKey: 'team',
    modeKey: 'team',
    assistantAction: 'team-invite',
    assistantAuditKey: 'team',
    label: 'Team',
    finishHint: 'Open Team to manage roles after they accept.',
    accent: accent('team'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'team',
      modeKey: 'team',
      assistantAction: 'team-invite',
      assistantAuditKey: 'team',
      title: 'Invite a teammate',
      intro:
        'Invitation emails send when your rules allow; otherwise this stays as a draft for an approver to release.',
      fields: [
        { id: 'email', label: 'Email', kind: 'email', placeholder: 'colleague@org.org' },
        { id: 'name', label: 'Full name (optional)', kind: 'text', placeholder: 'Alex Director' },
        { id: 'role', label: 'Role (optional)', kind: 'text', placeholder: 'staff' },
      ],
    }),
  },
  finance: {
    domainKey: 'finance',
    modeKey: 'financials',
    assistantAction: 'expense_request_create',
    assistantAuditKey: 'financial',
    label: 'Financials',
    finishHint: 'Open Financials → Spending to attach receipts and confirm category.',
    accent: accent('financials'),
    buildDefaultIntake: buildFinancePhilDefaultIntake,
  },
  volunteer: {
    domainKey: 'volunteer',
    modeKey: 'volunteers',
    assistantAction: 'volunteer-opportunity-create',
    assistantAuditKey: 'volunteers',
    label: 'Volunteer Signup',
    finishHint: 'Open Volunteers to review the signup draft before sharing it.',
    accent: accent('volunteers'),
    buildDefaultIntake: () => ({
      version: 1,
      domainKey: 'volunteer',
      modeKey: 'volunteers',
      assistantAction: 'volunteer-opportunity-create',
      assistantAuditKey: 'volunteers',
      title: 'Create a volunteer signup',
      intro:
        'This queues a **volunteer signup draft** for approval. Your team can refine wording before you share it.',
      fields: [
        { id: 'eventName', label: 'Event or gala name', kind: 'text', placeholder: 'Annual Gala' },
        { id: 'date', label: 'Event date', kind: 'date' },
        { id: 'location', label: 'Location', kind: 'text', placeholder: 'Venue or city' },
        {
          id: 'roles',
          label: 'Volunteer roles',
          kind: 'textarea',
          placeholder: 'Check-in, auction support, greeters',
          rows: 2,
        },
        {
          id: 'shifts',
          label: 'Shift windows',
          kind: 'textarea',
          placeholder: '4-6pm setup; 6-9pm guest support; 9-10pm cleanup',
          rows: 2,
        },
        { id: 'capacity', label: 'Volunteers needed', kind: 'number', placeholder: '12' },
        { id: 'signupDeadline', label: 'Signup deadline', kind: 'date' },
        { id: 'contactName', label: 'Contact person', kind: 'text', placeholder: 'Alex Rivera' },
        {
          id: 'contactEmail',
          label: 'Contact email',
          kind: 'email',
          placeholder: 'volunteers@mindlight.studio',
        },
        { id: 'notes', label: 'Instructions', kind: 'textarea', rows: 2 },
      ],
    }),
  },
};

export function getPhilDomainRegistryEntry(key: string): PhilDomainRegistryEntry | null {
  return DOMAIN_REGISTRY[key as PhilDomainKey] ?? null;
}
