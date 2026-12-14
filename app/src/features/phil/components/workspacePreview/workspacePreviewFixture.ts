/**
 * Test fixture: the `workspace_preview` card the server projects for thread 8's
 * food pantry (shape of `projectWorkspacePreviewCard` in
 * `supabase/functions/_shared/lam/lamTaskActionCardProjection.ts`).
 */
import type { PhilV3Card } from '@/types/philV3Envelope';
import type { TaskActionV1 } from '../../lam';

export const ASKER_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_ID = '33333333-3333-4333-8333-333333333333';

export const PANTRY_CARDS = [
  { title: 'Households this week', source: 'starter', status: 'ready', cardKey: 'households' },
  { title: 'Running low', source: 'starter', status: 'ready', cardKey: 'running-low' },
  {
    title: 'Pantry stock',
    source: 'view',
    status: 'ready',
    dataset: 'pantry_inventory',
    face: 'figure',
    metric: 'count',
    aggregation: 'count',
    window: 'all',
  },
  {
    title: 'Client satisfaction survey',
    source: 'none',
    status: 'cannot_show',
    reason: 'No data source for this card yet.',
  },
];

export const PANTRY_PREVIEW = {
  version: 1,
  purpose: 'Households served, stock running low and Saturday shifts',
  iconId: 'pantry',
  colorId: 'programs',
  cards: PANTRY_CARDS,
  sources: [{ label: 'Pantry sign-in sheet (Google Sheets)' }, { label: 'Programs' }],
  access: {
    audience: 'team',
    label: 'Everyone on the team sees it',
    coordinatorProfileId: OTHER_ID,
    coordinatorName: 'Jordan Reyes',
  },
  whoCanCreate: {
    rule: 'requester_or_admin',
    label: 'Only the person who asked, or an admin, can press Create.',
    requesterUserId: ASKER_ID,
  },
  deferred: ['Import the volunteer sign-up sheet'],
  notice: 'Nothing is created or copied until you press Create. Your data stays where it is.',
};

export const PANTRY_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Create the Food Pantry workspace',
  actionKind: 'assistant_action',
  target: 'stage_workspace_create',
  args: { title: 'Food Pantry', preview: PANTRY_PREVIEW },
  risk: 'commits_on_approve',
} as TaskActionV1;

export function pantryCard(overrides: Partial<PhilV3Card> = {}): PhilV3Card {
  return {
    id: 'lam-card-0-workspace-preview-food-pantry',
    kind: 'workspace_preview',
    title: 'Food Pantry',
    actions: [PANTRY_ACTION],
    data: {
      ...PANTRY_PREVIEW,
      title: 'Food Pantry',
      actionKind: 'assistant_action',
      target: 'stage_workspace_create',
      approveAction: 'workspace-agency-approve',
      primaryLabel: 'Create Food Pantry workspace',
    },
    ...overrides,
  };
}

export const PENDING_ROW = {
  id: 'wi-1',
  status: 'pending_approval',
  capability_key: 'stage_workspace_create',
  draft_action: { kind: 'phil_v3_staged_action', taskAction: PANTRY_ACTION },
};
