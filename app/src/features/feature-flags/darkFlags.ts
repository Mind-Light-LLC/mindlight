import { PHIL_THREAD_FEATURE_FLAGS } from './philThreadFlags';
import type { FeatureFlagDefinition } from './registry';
import { WORKSPACE_CAPABILITY_FEATURE_FLAGS } from './workspaceCapabilityFlags';

/**
 * Four-room flags and workspace capabilities, spread into `FEATURE_FLAGS` (kept in sibling
 * modules alongside `apiFlags.ts` so `registry.ts` stays well under the 300-line modularity
 * soft target). Mirrored in `supabase/functions/_shared/orgFeatureFlags/registry.ts`.
 */
export const FOUR_ROOM_FEATURE_FLAGS = [
  {
    key: 'cases.card_grid',
    owner: 'product-web',
    description: 'Shows the Cases room as one page of cards for caseworkers.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show households, case notes and resident messages, which are sensitive, and no card is gated by role yet.',
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'verification.eligibility_grid',
    owner: 'product-web',
    description:
      'Shows the Verification room: income checks, consents, eligibility receipts and passes.',
    defaultEnabled: false,
    rolloutRing: 'ring_0',
    redTier: true,
    redTierReason:
      "The cards show residents' income evidence, consents and eligibility decisions, which are sensitive.",
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'auditing.card_grid',
    owner: 'product-web',
    description: 'Shows the Auditing room as one page of cards for leadership and auditors.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The cards show every decision, payment and receipt on record, and no card is gated by role yet.',
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'financials.disbursements',
    owner: 'product-web',
    description: 'Shows assistance payment cards that unlock only when valid proof is on record.',
    defaultEnabled: false,
    rolloutRing: 'ring_0',
    redTier: true,
    redTierReason: 'The cards prepare payments to residents, which is money.',
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'rail.four_rooms',
    owner: 'product-web',
    description: 'Shows Home, Cases, Verification, Financials and Auditing in the workspace rail.',
    defaultEnabled: false,
    rolloutRing: 'ring_0',
    explicitOnly: true,
    redTier: true,
    redTierReason:
      'The rail opens the Cases, Verification and Financials rooms, which hold sensitive data and money.',
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'resident.verify',
    owner: 'product-web',
    description:
      'Lets a caseworker text a resident a verify link for consent and a bank or payroll connection.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'It sends messages to residents outside the organization and collects bank or payroll data, which is sensitive.',
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
  {
    key: 'wallet.pass',
    owner: 'product-web',
    description: 'Lets a resident add an eligibility pass to Apple Wallet or Google Wallet.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      "The pass publishes a resident's eligibility outside the workspace, which is publication of sensitive data.",
    addedOn: '2026-11-17',
    removeBy: '2027-03-31',
  },
] as const satisfies readonly FeatureFlagDefinition[];

export const WORKSPACE_DARK_FEATURE_FLAGS = [
  {
    key: 'phil.liquid_glass_simple_bar',
    owner: 'phil-platform',
    description:
      'Shows the simplified three-element Apple Liquid Glass Phil chat bar in the workspace.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'org.record_model_v2',
    owner: 'product-web',
    description:
      'Shows the Wikidata-aligned Organization Record v2 surfaces in Settings and Verification.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Edits organization identity and compliance facts that surface on the governed record.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.manage_page',
    owner: 'phil-platform',
    description: 'Shows the dedicated Phil management page and its workspace rail entry.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Controls organization-wide Phil task configuration and autonomy surfaces.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.actors_runtime',
    owner: 'phil-platform',
    description: 'Enables the Phil Actors background runtime for the workspace.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Runs background Phil actors over governed organization data and staged actions.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.send_to_user_gate',
    owner: 'phil-platform',
    description:
      'Enables the Phil Send-to-User delivery gate for workspace notifications and messages.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Governs outbound Phil delivery to staff and workspace members.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.monitors_v1',
    owner: 'phil-platform',
    description: 'Enables Phil Monitors v1 standing checks over the organization record.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Monitors grant, donor, and financial thresholds on the governed record.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.dreaming_currents',
    owner: 'phil-platform',
    description: 'Enables Phil Dreaming Currents background synthesis over workspace activity.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Synthesizes organization memory and record patterns across governed domains.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.live_voice',
    owner: 'phil-platform',
    description: 'Shows the two-way live voice button in the Phil composer for the organization.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-11-30',
    removeBy: '2027-03-31',
  },
  {
    key: 'workspace.genesis',
    owner: 'product-web',
    description: 'Shows the Describe it and Start from one tabs in the New workspace popover.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Phil reads a sheet the organization chooses, which can hold client or personal data, and proposes lists that will hold it.',
    addedOn: '2026-12-02',
    removeBy: '2027-03-31',
  },
  {
    key: 'workspace.store',
    owner: 'product-web',
    description:
      'Shows shared workspaces from other nonprofits and the Workspace Store panel in Settings.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Sharing a workspace lists it outside the organization, which is publication.',
    addedOn: '2026-12-02',
    removeBy: '2027-03-31',
  },
  {
    key: 'forms.phone_questionnaire',
    owner: 'product-web',
    description:
      'Lets coordinators stage and approve 1-by-1 text and voice-leapfrog phone questionnaires to cohorts.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Sends outbound questionnaire prompts to volunteers and community members after human approval.',
    addedOn: '2026-12-06',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil_gemma4_v8_multilora',
    owner: 'phil-platform',
    description:
      'Routes Phil inference to the Gemma 4 31B Multi-LoRA v8 vLLM endpoint across workspaces while honoring per-organization kill switches.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Routes Phil model inference over organization records, grants, and donor data to a new Multi-LoRA vLLM endpoint.',
    addedOn: '2026-12-10',
    removeBy: '2027-03-31',
  },
  {
    key: 'agent_tasks',
    owner: 'phil-platform',
    description:
      'Lets Phil start long background tasks from chat that keep running after the chat closes and alert the person when they end.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Phil works over organization records unattended and stages changes for review; texts and emails go out when a task ends.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  ...WORKSPACE_CAPABILITY_FEATURE_FLAGS,
  ...PHIL_THREAD_FEATURE_FLAGS,
] as const satisfies readonly FeatureFlagDefinition[];
