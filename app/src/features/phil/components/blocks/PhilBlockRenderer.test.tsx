import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilBlockRenderer } from './PhilBlockRenderer';
import { isKnownBlockKind, resolveBlockComponent } from './blockRegistry';
import { PhilDocumentBlock } from './PhilDocumentBlock';
import { PhilEntityChipBlock } from './PhilEntityChipBlock';
import { PhilBlockUnknown } from './PhilBlockUnknown';
import { PhilActivityBlock } from './PhilActivityBlock';
import type { PhilBlock, PhilCard } from '@/types/philEnvelope';
import { PhilWidgetPreviewBlockLazy } from './widgetPreview/PhilWidgetPreviewBlockLazy';
import type { PhilWidgetPreviewClientBlock } from './widgetPreview/widgetPreviewModel';

vi.mock('./widgetPreview/PhilWidgetPreviewBlock', () => ({
  PhilWidgetPreviewBlock: (props: {
    block: PhilWidgetPreviewClientBlock;
    allowApply?: boolean;
  }) => (
    <div data-testid="widget-preview-stub" data-allow={String(props.allowApply)}>
      {props.block.draft.name}
    </div>
  ),
}));

const grantCard: PhilCard = {
  id: 'grant-review',
  kind: 'grant_opportunity',
  title: 'Community Foundation',
  data: {
    program: 'Community Grant',
    fit: 'Possible',
    deadline: 'Rolling',
    amount: '$50,000',
    eligibility: 'Nonprofits',
    whyMatch: 'Supports community programs.',
    missing: 'Confirm current terms.',
    sourceUrl: 'https://funder.example/grant',
  },
};

describe('PhilBlockRenderer', () => {
  it('forwards a grant Save click once through the real block dispatcher', () => {
    const onSaveGrantOpportunity = vi.fn();
    render(
      <PhilBlockRenderer
        blocks={[{ kind: 'card', card: grantCard }]}
        allowApply
        onSaveGrantOpportunity={onSaveGrantOpportunity}
      />,
    );
    const save = screen.getByRole('button', { name: 'Save opportunity' });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(onSaveGrantOpportunity).toHaveBeenCalledExactlyOnceWith(grantCard);
  });

  it('keeps grant saving disabled for read-only viewers or an absent handler', () => {
    const onSaveGrantOpportunity = vi.fn();
    const blocks: PhilBlock[] = [{ kind: 'card', card: grantCard }];
    const { rerender } = render(
      <PhilBlockRenderer
        blocks={blocks}
        allowApply={false}
        onSaveGrantOpportunity={onSaveGrantOpportunity}
      />,
    );
    const save = screen.getByRole('button', { name: 'Save opportunity' });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(onSaveGrantOpportunity).not.toHaveBeenCalled();
    rerender(<PhilBlockRenderer blocks={blocks} allowApply />);
    expect(screen.getByRole('button', { name: 'Save opportunity' })).toBeDisabled();
  });

  it.each(['grant_opportunity', 'grant_exclusions'] as const)(
    'retains every citation when dispatching a %s card',
    (kind) => {
      const card: PhilCard = {
        ...grantCard,
        kind,
        data: { ...grantCard.data, entries: ['Only school districts are eligible.'] },
        citations: [
          {
            kind: 'web',
            sourceId: 'grant-source',
            url: 'https://funder.example/grant',
            title: 'Current grant terms',
          },
          { kind: 'program', programId: 'p1', sourceClass: 'verified_internal' },
        ],
      };
      render(<PhilBlockRenderer blocks={[{ kind: 'card', card }]} />);
      const citations = screen.getByTestId('phil-card-citations');
      expect(citations.querySelectorAll('[data-citation-id]')).toHaveLength(2);
      expect(citations.querySelector('[data-citation-id="program:p1"]')).not.toBeNull();
    },
  );

  it('shows known cash match, application format and response timing in the dispatched card', () => {
    const card: PhilCard = {
      ...grantCard,
      data: {
        ...grantCard.data,
        matchRequired: '20% cash',
        askFormat: 'Letter of inquiry',
        responseTime: 'about 2 months',
      },
    };
    render(<PhilBlockRenderer blocks={[{ kind: 'card', card }]} />);
    expect(screen.getByText('20% cash')).toBeInTheDocument();
    expect(screen.getByText('Letter of inquiry')).toBeInTheDocument();
    expect(screen.getByText('about 2 months')).toBeInTheDocument();
  });

  it('names unknown grant terms instead of implying zero cash or no waiting period', () => {
    render(<PhilBlockRenderer blocks={[{ kind: 'card', card: grantCard }]} />);
    for (const label of ['Cash match required', 'Application format', 'Response time']) {
      expect(screen.getByText(label).parentElement).toHaveTextContent('Not stated');
    }
  });

  it('renders a mixed block list in order, dispatching each kind to its component', () => {
    const blocks: PhilBlock[] = [
      { kind: 'prose', markdown: 'Intro prose.' },
      { kind: 'metric', label: 'Donors', value: '1,000' },
      { kind: 'table', columns: ['A'], rows: [['x']] },
      { kind: 'callout', tone: 'tip', body: 'A tip.' },
      {
        kind: 'card',
        card: { id: 'c1', kind: 'summary', title: 'Card title', summary: 'Summary.' },
      },
    ];
    render(<PhilBlockRenderer blocks={blocks} />);

    expect(screen.getByTestId('phil-block-prose')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-metric')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-table')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-callout')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card')).toBeInTheDocument();

    // Order is preserved: prose appears before the metric in the DOM.
    const list = screen.getByTestId('phil-block-list');
    const prose = screen.getByTestId('phil-block-prose');
    const metric = screen.getByTestId('phil-block-metric');
    expect(prose.compareDocumentPosition(metric) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list).toContainElement(prose);
  });

  it('dispatches an unknown kind to the generic fallback (no crash, no blank)', () => {
    const blocks = [
      { kind: 'prose', markdown: 'Known.' },
      { kind: 'hologram', payload: 1 },
    ] as unknown as PhilBlock[];
    render(<PhilBlockRenderer blocks={blocks} />);
    expect(screen.getByTestId('phil-block-prose')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-unknown')).toHaveTextContent('hologram');
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<PhilBlockRenderer blocks={[]} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('phil-block-list')).toBeNull();
  });

  it('resolves document + entity_chip to their renderers, not the unknown fallback', () => {
    expect(isKnownBlockKind('document')).toBe(true);
    expect(isKnownBlockKind('entity_chip')).toBe(true);
    expect(isKnownBlockKind('hologram')).toBe(false);

    const docBlock: PhilBlock = {
      kind: 'document',
      title: 'LOI draft',
      format: 'markdown',
      body: 'Dear program officer,',
    };
    const chipBlock = { kind: 'entity_chip', label: 'Prospects' } as unknown as PhilBlock;
    expect(resolveBlockComponent(docBlock)).toBe(PhilDocumentBlock);
    expect(resolveBlockComponent(chipBlock)).toBe(PhilEntityChipBlock);

    const unknown = { kind: 'hologram' } as unknown as PhilBlock;
    expect(resolveBlockComponent(unknown)).toBe(PhilBlockUnknown);
  });

  it('threads onCitationActivate to a presentational block so its pill navigates', () => {
    const onCitationActivate = vi.fn();
    const blocks: PhilBlock[] = [
      {
        kind: 'prose',
        markdown: 'Grounded answer.',
        citations: [{ kind: 'program', programId: 'p1', sourceClass: 'verified_internal' }],
      },
    ];
    const { container } = render(
      <PhilBlockRenderer blocks={blocks} onCitationActivate={onCitationActivate} />,
    );
    const pill = container.querySelector<HTMLButtonElement>('[data-citation-id="program:p1"]');
    expect(pill).not.toBeNull();
    fireEvent.click(pill as HTMLButtonElement);
    expect(onCitationActivate).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'program', programId: 'p1' }),
    );
  });

  it('renders a document + entity_chip block through the dispatcher', () => {
    const blocks = [
      { kind: 'document', title: 'LOI draft', format: 'markdown', body: 'Dear program officer,' },
      { kind: 'entity_chip', label: 'Prospects', count: 3 },
    ] as unknown as PhilBlock[];
    render(<PhilBlockRenderer blocks={blocks} />);
    expect(screen.getByTestId('phil-block-document')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-document-title')).toHaveTextContent('LOI draft');
    expect(screen.getByTestId('phil-block-entity-chip')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
  });

  it('renders a finances block through the same registry, approval disabled without a handler', async () => {
    const release = {
      kind: 'finances.restriction_release',
      id: 'rr-1',
      currency: 'USD',
      fund: { id: 'f-1', name: 'General fund', restriction: 'temporarily_restricted' },
      restrictedMinor: 1_000,
      releaseMinor: 500,
      purpose: 'Stipends.',
      term: { source: 'Grant agreement', clause: 'Stipends allowed.' },
      requiresApproval: true,
      approvalRevision: 2,
    } as unknown as PhilBlock;
    const { rerender } = render(<PhilBlockRenderer blocks={[release]} />);
    // The Finances views load lazily on the first finances block.
    expect(await screen.findByTestId('finances-block-restriction-release')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
    expect(screen.getByTestId('finances-approval-approve')).toBeDisabled();

    const onApprove = vi.fn();
    rerender(<PhilBlockRenderer blocks={[release]} financesActions={{ onApprove }} />);
    // The approval fires only on an explicit click.
    expect(onApprove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('finances-approval-approve'));
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: 'rr-1' }));
  });

  it('groups consecutive grant_opportunity cards into a horizontal scroll-snap carousel', () => {
    const secondGrantCard: PhilCard = {
      ...grantCard,
      id: 'grant-review-2',
      title: 'Weingart Foundation',
      data: {
        ...grantCard.data,
        program: 'Unrestricted Operating Support',
        fit: 'Strong',
        fitPercent: 94,
      },
    };
    render(
      <PhilBlockRenderer
        blocks={[
          { kind: 'card', card: grantCard },
          { kind: 'card', card: secondGrantCard },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-grant-carousel')).toBeInTheDocument();
    expect(screen.getByText('2 grants fit · sorted by fit')).toBeInTheDocument();
    expect(screen.getAllByTestId('phil-grant-decision-card')).toHaveLength(2);
  });

  it('dispatches an activity block to its renderer and a human-only callout to the block tone', () => {
    expect(isKnownBlockKind('activity')).toBe(true);
    const activity: PhilBlock = {
      kind: 'activity',
      person: { name: 'Maria Chen', role: 'Grants Manager' },
      items: [{ at: '2026-12-10T09:12:00', verb: 'Uploaded', object: '2025 audited financials' }],
    };
    expect(resolveBlockComponent(activity)).toBe(PhilActivityBlock);
    render(
      <PhilBlockRenderer
        blocks={[
          activity,
          {
            kind: 'callout',
            tone: 'block',
            title: "Phil can't send refunds",
            body: 'Only people move money.',
            who: [{ name: 'Dev Patel' }],
            where: 'in Stripe',
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-block-activity')).toHaveTextContent('Maria Chen');
    expect(screen.getByTestId('phil-block-callout')).toHaveAttribute('data-callout-tone', 'block');
    expect(screen.getByTestId('phil-block-callout-person')).toHaveTextContent('Dev Patel');
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
  });

  it('renders nothing for a malformed activity block instead of crashing', () => {
    const blocks = [
      { kind: 'prose', markdown: 'Known.' },
      { kind: 'activity', person: null, items: [{ verb: 'x' }] },
    ] as unknown as PhilBlock[];
    render(<PhilBlockRenderer blocks={blocks} />);
    expect(screen.getByTestId('phil-block-prose')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-block-activity')).toBeNull();
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
  });

  it('resolves a staged-card preview to its lazy renderer and threads allowApply', async () => {
    const preview: PhilWidgetPreviewClientBlock = {
      kind: 'widget_preview',
      nonprofitId: 'org-1',
      conversationId: null,
      draft: {
        name: 'Spring Gala RSVPs',
        summary: '',
        tab: 'events',
        face: 'goal',
        view: null,
        args: {},
      },
    };
    expect(resolveBlockComponent(preview)).toBe(PhilWidgetPreviewBlockLazy);
    expect(isKnownBlockKind('widget_preview')).toBe(false);
    render(<PhilBlockRenderer blocks={[preview]} allowApply={false} />);
    const stub = await screen.findByTestId('widget-preview-stub');
    expect(stub).toHaveTextContent('Spring Gala RSVPs');
    expect(stub).toHaveAttribute('data-allow', 'false');
    expect(screen.queryByTestId('phil-block-unknown')).toBeNull();
  });
});
