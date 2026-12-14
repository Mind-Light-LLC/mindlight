import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilV3Card } from '@/types/philV3Envelope';
import type { PhilWidgetPreviewClientBlock } from '../blocks/widgetPreview/widgetPreviewModel';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import type { PhilBlockAffordances } from './usePhilBlockAffordances';

const { flagOn } = vi.hoisted(() => ({ flagOn: { value: false } }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.widget_create' && flagOn.value,
}));
vi.mock('../PhilMessageStructuredActions', () => ({ PhilMessageStructuredActions: () => null }));
vi.mock('../PhilProgramDraftActionHost', () => ({ PhilProgramDraftActionHost: () => null }));
vi.mock('../WorkflowRequestCta', () => ({ WorkflowRequestCta: () => null }));
vi.mock('../letters/letterModel', () => ({ letterModelFromMessage: () => null }));
vi.mock('../blocks/PhilCardBlock', () => ({
  PhilCardBlock: ({ block }: { block: { card: PhilV3Card } }) => (
    <div data-testid="generic-staged-card">{block.card.title}</div>
  ),
}));
vi.mock('../blocks/widgetPreview/PhilWidgetPreviewBlock', () => ({
  PhilWidgetPreviewBlock: ({ block }: { block: PhilWidgetPreviewClientBlock }) => (
    <div data-testid="widget-preview">
      {block.draft.name} on {block.draft.tab} for {block.nonprofitId} in{' '}
      {block.conversationId ?? 'none'}
    </div>
  ),
}));

import { PhilAnswerActions } from './PhilAnswerActions';

const staged = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Stage stage_widget_create for approval',
  actionKind: 'assistant_action',
  target: 'stage_widget_create',
  args: { name: 'Spring Gala RSVPs', tab: 'events', face: 'goal' },
  risk: 'commits_on_approve',
};
const stagedCard = {
  id: 'staged',
  kind: 'action',
  title: 'Stage widget',
  actions: [staged],
} as unknown as PhilV3Card;
const otherCard = { id: 'other', kind: 'action', title: 'Other card' } as PhilV3Card;

const msg = {
  id: 'm1',
  role: 'assistant',
  content: 'Here is a preview with today’s numbers.',
  taskActions: [staged],
  cards: [stagedCard, otherCard],
} as unknown as PhilRenderableMessage;

const affordances = {} as PhilBlockAffordances;

function renderActions(nonprofitId: string | null = 'org-1') {
  return render(
    <PhilAnswerActions
      msg={msg}
      nonprofitId={nonprofitId}
      conversationId="conv-1"
      allowDomainIntakeSubmit
      lamExecutionEnabled={false}
      lamApplyingRunId={null}
      onApplyLamPlan={undefined}
      affordances={affordances}
      mountStructuredActions={false}
      programDraftEnabled={false}
      hasDisplayBlocks={false}
    />,
  );
}

beforeEach(() => {
  flagOn.value = false;
});

describe('PhilAnswerActions widget preview (phil.widget_create)', () => {
  it('with the flag off renders exactly the cards it did before, and no preview', () => {
    renderActions();
    const cards = screen.getAllByTestId('generic-staged-card').map((el) => el.textContent);
    expect(cards).toEqual(['Stage widget', 'Other card']);
    expect(screen.queryByTestId('widget-preview')).toBeNull();
  });

  it('with the flag on draws the preview in place of the generic staged card', async () => {
    flagOn.value = true;
    renderActions();
    expect((await screen.findByTestId('widget-preview')).textContent).toBe(
      'Spring Gala RSVPs on events for org-1 in conv-1',
    );
    const cards = screen.getAllByTestId('generic-staged-card').map((el) => el.textContent);
    expect(cards).toEqual(['Other card']);
  });

  it('with the flag on but no workspace keeps the generic card', () => {
    flagOn.value = true;
    renderActions(null);
    expect(screen.queryByTestId('widget-preview')).toBeNull();
    expect(screen.getAllByTestId('generic-staged-card')).toHaveLength(2);
  });
});
