/**
 * Domain-specific empty-state copy for assistant responses.
 */

export const EMPTY_GUIDANCE = {
  events: {
    message: 'No events yet. This is a fresh start!',
    steps: [
      'Say "Plan an event" and I\'ll walk you through creating one',
      'You can also go to the Events tab and click "New Event"',
      'Import past events from a spreadsheet via the Events settings',
    ],
  },
  donors: {
    message: 'No donor records found yet.',
    steps: [
      'Connect a CRM (Bloomerang, DonorPerfect, etc.) in the Integrations tab to import existing donors',
      'Connect Stripe to automatically track online donations',
      'Upload a CSV of past donors from the Donors tab',
      'Tell me about a donor and I can add them manually',
    ],
  },
  grants: {
    message: 'No grants in your pipeline yet.',
    steps: [
      'Say "Draft proposal" and I\'ll help you start a grant application',
      'Use the Grant Discovery tool to find matching opportunities',
      'Add a grant manually from the Grants tab',
    ],
  },
  campaigns: {
    message: 'No campaigns created yet.',
    steps: [
      'Say "New campaign" and I\'ll help you set one up',
      'Go to the Campaigns tab to create your first fundraising campaign',
      'Import past campaign data from your CRM integration',
    ],
  },
  financials: {
    message: 'No financial data available yet.',
    steps: [
      'Connect Stripe in Settings > Integrations to track donations automatically',
      'Connect Plaid to link your bank accounts for transaction tracking',
      'Connect QuickBooks for full financial reporting',
      'Set up a budget in the Financials tab to start tracking spending',
    ],
  },
  budget: {
    message: 'No active budget set up yet.',
    steps: [
      'Go to the Financials tab and create your first budget',
      'Connect QuickBooks to import your existing budget categories',
      'I can help you draft a simple annual budget if you tell me your main expense categories',
    ],
  },
  funds: {
    message: 'No funds or allocations set up yet.',
    steps: [
      'Go to the Financials tab > Fund Accounting to create your first fund',
      'Common funds to set up: General Operating, Program-Restricted, Capital Reserve',
      'Connect your accounting software to import fund categories',
    ],
  },
  team: {
    message: 'No team members added yet.',
    steps: [
      'Invite your first team member by sharing their email',
      'Go to the Team tab and click "Invite Member"',
      'Set up roles (Executive Director, Board, Staff, Volunteer) for proper permissions',
    ],
  },
  programs: {
    message: 'No program goals tracked yet.',
    steps: [
      'Go to the Programs tab to define your first program and its outcomes',
      'Set up measurable goals so we can track impact over time',
      'Import program data from your grant reports',
    ],
  },
};

/**
 * Formats empty state into a readable assistant message with next steps.
 */
export function formatEmptyState(domain: string): string {
  const guidance = EMPTY_GUIDANCE[domain as keyof typeof EMPTY_GUIDANCE];
  if (!guidance) return 'No data found.';
  const steps = guidance.steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
  return `${guidance.message}\n\n**Here's how to get started:**\n${steps}`;
}
