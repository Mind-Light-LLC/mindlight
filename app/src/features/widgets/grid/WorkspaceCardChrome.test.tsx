import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeCardLensOverride } from './cardLensStore';
import { cardRegistry } from './cardModule';
import type { CardModule } from './cardModule';
import { defaultLayout } from './cardLayout';
import { defineCard, cardSize } from './cardSizes';
import {
  ADD_BUTTON,
  CardCell,
  WorkspacePageHeader,
  buildGalleryOfferings,
  focusAfter,
  pictureSlot,
} from './WorkspaceCardChrome';

const sampleModule: CardModule = {
  card: defineCard({
    key: 'cash-on-hand',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    hasSummaryFace: true,
    size: {
      min: cardSize(1, 1),
      max: cardSize(4, 2),
      presets: [cardSize(1, 1), cardSize(2, 2), cardSize(4, 2)],
      defaultSize: cardSize(2, 2),
    },
  }),
  icon: Wallet,
  popup: { size: 'wide', sentence: 'Four months of runway.' },
  useCardState: () => ({ status: 'ready' }),
  stencil: {
    kind: 'figure',
    useModel: (view) => ({
      value: { display: '$48,250' },
      line: `${view.sizeClass}, ${view.visibility}`,
    }),
  },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'Details',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};

describe('WorkspaceCardChrome helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('picks added key, neighbor after removal, or ADD_BUTTON when empty', () => {
    expect(focusAfter(['a', 'b'], ['a', 'b', 'c'])).toBe('c');
    expect(focusAfter(['a', 'b', 'c'], ['a', 'c'])).toBe('c');
    expect(focusAfter(['a'], [])).toBe(ADD_BUTTON);
    expect(focusAfter(['a', 'b'], ['a', 'b'])).toBeNull();
  });

  it('builds a lifted picture slot clamped to maxSize and renders CardCell with optional lens overrides', () => {
    const slot = pictureSlot(sampleModule, { tier: 0, role: 'owner' });
    expect(slot.lifted).toBe(true);
    expect(slot.size).toEqual(cardSize(4, 2));
    expect(slot.sizeClass).toBe('large');

    const onOpen = vi.fn();
    const { rerender } = render(
      <CardCell
        module={sampleModule}
        slot={slot}
        viewer={{ tier: 0, role: 'owner' }}
        orgKey="org-a"
        onOpen={onOpen}
      />,
    );
    expect(screen.getByText('Cash on hand')).toBeInTheDocument();
    expect(screen.getByText('large, full')).toBeInTheDocument();

    writeCardLensOverride(
      'finances',
      'cash-on-hand',
      { title: 'Operating reserve', sentence: 'Six months liquid cash.' },
      'org-a',
    );
    rerender(
      <CardCell
        module={sampleModule}
        slot={slot}
        viewer={{ tier: 0, role: 'owner' }}
        orgKey="org-a"
        onOpen={onOpen}
      />,
    );
    expect(screen.getByText('Operating reserve')).toBeInTheDocument();
    expect(screen.getByTestId('card-lens-sentence')).toHaveTextContent('Six months liquid cash.');
  });

  it('computes gallery offerings for v8 tray and legacy gallery sheet', () => {
    const reg = cardRegistry('finances', [sampleModule]);
    const emptyLayout = defaultLayout([], reg.catalog);
    const res = buildGalleryOfferings({
      hasCustomGallery: false,
      isV8Chrome: false,
      arranging: true,
      galleryOpen: true,
      layout: emptyLayout,
      catalog: reg.catalog,
      modules: reg.modules,
      viewer: { tier: 0, role: 'owner' },
    });
    expect(res.offeredEntries).toHaveLength(1);
    expect(res.offered).toHaveLength(1);
  });
});

describe('WorkspacePageHeader', () => {
  it('renders v8 chrome header, brief, notice, and toggles Arrange', () => {
    const onSetArranging = vi.fn();
    render(
      <WorkspacePageHeader
        isV8Chrome
        title="Donors"
        subtitle="Relationships and retention"
        freshnessLabel="Updated just now"
        brief="Three donors need a thank-you."
        notice="Custom notice"
        status="ready"
        arranging={false}
        uncontrolledArranging
        hasCustomGallery={false}
        doorStyle={{}}
        addButtonRef={createRef<HTMLButtonElement>()}
        onSetArranging={onSetArranging}
        onOpenGallery={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Donors' })).toBeInTheDocument();
    expect(screen.getByText('Updated just now')).toBeInTheDocument();
    expect(screen.getByText('Three donors need a thank-you.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Custom notice');

    fireEvent.click(screen.getByTestId('grid-arrange'));
    expect(onSetArranging).toHaveBeenCalledWith(true);

    const onRequestRefresh = vi.fn();
    window.addEventListener('ml-request-tab-refresh', onRequestRefresh);
    fireEvent.click(screen.getByTestId('tab-refresh-btn'));
    expect(onRequestRefresh).toHaveBeenCalledTimes(1);
    window.removeEventListener('ml-request-tab-refresh', onRequestRefresh);
  });

  it('renders legacy arrange controls and opens gallery when arranging', () => {
    const onOpenGallery = vi.fn();
    render(
      <WorkspacePageHeader
        isV8Chrome={false}
        notice={null}
        status="ready"
        arranging
        uncontrolledArranging
        hasCustomGallery={false}
        doorStyle={{}}
        addButtonRef={createRef<HTMLButtonElement>()}
        onSetArranging={vi.fn()}
        onOpenGallery={onOpenGallery}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add a card' }));
    expect(onOpenGallery).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });
});
