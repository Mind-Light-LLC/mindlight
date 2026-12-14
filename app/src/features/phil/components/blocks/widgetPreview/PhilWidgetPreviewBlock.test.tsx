import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilWidgetPreviewClientBlock } from './widgetPreviewModel';

const { listWorkItems, executeWorkItem, loadCustomViewSnapshot } = vi.hoisted(() => ({
  listWorkItems: vi.fn(),
  executeWorkItem: vi.fn(),
  loadCustomViewSnapshot: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { listWorkItems },
  assistantActions: { executeWorkItem },
}));
vi.mock('@features/widgets', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadCustomViewSnapshot,
}));

import { PhilWidgetPreviewBlock } from './PhilWidgetPreviewBlock';

const args = { name: 'Spring Gala RSVPs', tab: 'events' };
const block: PhilWidgetPreviewClientBlock = {
  kind: 'widget_preview',
  nonprofitId: 'org-1',
  conversationId: 'conv-1',
  draft: {
    name: 'Spring Gala RSVPs',
    summary: 'Tracks RSVPs for the Spring Gala.',
    tab: 'events',
    face: 'goal',
    view: {
      title: 'Spring Gala RSVPs',
      mark: 'rings',
      dataset: 'event_rsvps',
      detailLevel: 'summary',
      span: 'standard',
    },
    args,
  },
};
const gala = {
  id: 'ev-1',
  title: 'Spring Gala',
  eventAt: '2099-04-10T18:00:00Z',
  closeAt: '2099-04-03T00:00:00Z',
  capacityCount: 120,
  rsvpCount: 61,
  newRsvpCount: 9,
};
const pending = {
  id: 'wi-1',
  status: 'pending_approval',
  capability_key: 'stage_widget_create',
  draft_action: { taskAction: { args } },
};

beforeEach(() => {
  listWorkItems.mockReset();
  executeWorkItem.mockReset();
  loadCustomViewSnapshot.mockReset();
  listWorkItems.mockResolvedValue({ data: [pending], error: null });
});

describe('PhilWidgetPreviewBlock', () => {
  it("draws the card face with today's numbers, where it lands, and Add", async () => {
    loadCustomViewSnapshot.mockResolvedValue({ events: [gala] });
    render(<PhilWidgetPreviewBlock block={block} allowApply />);
    expect(screen.getByRole('region', { name: 'Card preview: Spring Gala RSVPs' })).toBeTruthy();
    expect((await screen.findAllByText('61 of 120')).length).toBeGreaterThan(0);
    expect(screen.getByTestId('phil-widget-preview-place').textContent).toBe('Events');
    expect(screen.getByText('Goal')).toBeTruthy();
    expect(screen.getByText('Not on your page until you add it')).toBeTruthy();
    const add = screen.getByRole('button', { name: 'Add to Events' });
    await waitFor(() => expect(add).toBeEnabled());
  });

  it('Add runs the existing approval once, then shows the card as added', async () => {
    loadCustomViewSnapshot.mockResolvedValue({ events: [gala] });
    executeWorkItem.mockResolvedValue({ success: true, data: null, message: 'Approved and run.' });
    render(<PhilWidgetPreviewBlock block={block} allowApply />);
    const add = screen.getByRole('button', { name: 'Add to Events' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    await screen.findByText('Added. You can move or remove it from the card menu.');
    expect(executeWorkItem).toHaveBeenCalledExactlyOnceWith('wi-1', {
      assistantKey: 'phil',
      conversationId: 'conv-1',
    });
    expect(screen.queryByRole('button', { name: 'Add to Events' })).toBeNull();
    expect(screen.getByTestId('phil-widget-preview').getAttribute('data-state')).toBe('added');
  });

  it("shows the face with a can't-show note and no figure when numbers fail", async () => {
    loadCustomViewSnapshot.mockResolvedValue({});
    render(<PhilWidgetPreviewBlock block={block} allowApply />);
    expect(await screen.findByText("Phil can't show this yet")).toBeTruthy();
    expect(screen.queryByText('61 of 120')).toBeNull();
    expect(screen.queryByText('0 records')).toBeNull();
    expect(screen.getByText('Spring Gala RSVPs')).toBeTruthy();
  });

  it('says it has no numbers to preview for a card with no view', async () => {
    render(<PhilWidgetPreviewBlock block={{ ...block, draft: { ...block.draft, view: null } }} />);
    expect(screen.getByText(/has no live numbers to preview/)).toBeTruthy();
    expect(screen.getByText('Spring Gala RSVPs', { selector: 'h3' })).toBeTruthy();
    expect(loadCustomViewSnapshot).not.toHaveBeenCalled();
    expect(screen.queryByText('Size')).toBeNull();
  });

  it('keeps Add disabled with a reason in a read-only thread', async () => {
    loadCustomViewSnapshot.mockResolvedValue({ events: [gala] });
    render(<PhilWidgetPreviewBlock block={block} allowApply={false} />);
    await screen.findAllByText('61 of 120');
    expect(screen.getByRole('button', { name: 'Add to Events' })).toBeDisabled();
    expect(screen.getByTestId('phil-widget-preview-note').textContent).toMatch(/read only/);
  });

  it('says when the draft is not in approvals, and Add stays off', async () => {
    loadCustomViewSnapshot.mockResolvedValue({ events: [gala] });
    listWorkItems.mockResolvedValue({ data: [], error: null });
    render(<PhilWidgetPreviewBlock block={block} allowApply />);
    expect(await screen.findByText(/not in your approvals yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to Events' })).toBeDisabled();
  });
});
