import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@components/ui/Toast';
import { ExpandedStencilSurface } from '../grid/stencils/expanded/ExpandedStencilSurface';
import {
  buildRegistryForMockupPage,
  parseExternalMockupJson,
  type MockupStudioPageSpec,
} from './canonicalMockupSpecAdapter';

const SAMPLE_PAGE_SPEC: MockupStudioPageSpec = {
  page: 'finances',
  title: 'Finances',
  subtitle: 'Restricted funds preview',
  freshness: 'Live fixture',
  brief: 'Inspect restricted fund balances.',
  cards: [
    {
      key: 'funds',
      title: 'Restricted Funds',
      page: 'finances',
      faceStencil: 'figure',
      wide: true,
      figure: '$185,000',
      chip: '1 variance',
      warn: true,
      line: '3 active restricted funds',
      popupSentence: 'Restricted fund balances reconciled.',
      popupSource: 'Confirmed books.',
      popupSpec: {
        stencil: 'ledger',
        page: 'finances',
        primary: {
          figure: '$185,000',
          label: 'Restricted cash',
          status: '1 variance',
          warn: true,
        },
        secondary: [],
      },
      links: [
        {
          id: 'fin-to-grants',
          targetPage: 'grants',
          targetCardKey: 'awards',
          workspaceLabel: 'Grants',
          detail: '2 active awards',
        },
      ],
    },
  ],
};

describe('canonicalMockupSpecAdapter', () => {
  it('builds a valid CardRegistry and renders the card expanded stencil', () => {
    const onHopCard = vi.fn();
    const built = buildRegistryForMockupPage(SAMPLE_PAGE_SPEC, onHopCard);

    expect(built.seeds).toEqual(['funds']);
    expect(built.linksByCard.get('funds')).toHaveLength(1);

    const mod = built.registry.modules.get('funds');
    expect(mod).toBeDefined();
    expect(mod?.useCardState()).toEqual({ status: 'ready' });
    if (mod) {
      const model = mod.stencil.useModel({
        size: { colSpan: 2, rowSpan: 1 },
        sizeClass: 'wide',
        visibility: 'full',
      });
      expect(model).toMatchObject({
        value: { display: '$185,000' },
        status: { label: '1 variance', tone: 'warn' },
      });

      render(
        <ToastProvider>
          <ExpandedStencilSurface
            stencil={mod.expanded}
            context={{
              card: mod.card,
              page: mod.card.page,
              visibility: 'full',
              collapse: vi.fn(),
              open: vi.fn(),
            }}
            title={mod.card.title}
            icon={mod.icon}
            page={mod.card.page}
          />
        </ToastProvider>,
      );
      expect(screen.getByTestId('expanded-stencil-layer')).toBeInTheDocument();
      expect(screen.getAllByText('$185,000').length).toBeGreaterThan(0);
    }
  });

  it('parses external mockup JSON across workspaces, links, pass-through pages, and error cases', () => {
    expect(() => parseExternalMockupJson('[]')).toThrow('Mockup JSON must be an object.');
    expect(() => parseExternalMockupJson('{"popups":{}}')).toThrow(
      'JSON spec must include at least one popup or page.',
    );

    const passThrough = parseExternalMockupJson(
      JSON.stringify({
        title: 'Direct Spec',
        defaultPage: 'finances',
        defaultCardKey: 'funds',
        pages: [SAMPLE_PAGE_SPEC],
      }),
    );
    expect(passThrough.title).toBe('Direct Spec');
    expect(passThrough.pages).toHaveLength(1);

    const converted = parseExternalMockupJson(
      JSON.stringify({
        title: 'Cross Workspace Spec',
        popups: {
          'cash-ledger': {
            workspace: 'financials',
            title: 'Cash Ledger',
            stencil: 'unknown-stencil',
            primary: { figure: '$90K', label: 'Operating cash', status: 'Healthy' },
            links: [{ targetPopup: 'ab488-check', label: 'Compliance', detail: 'AB 488' }],
          },
          'ab488-check': {
            workspace: 'compliance',
            title: 'AB 488 Check',
            stencil: 'compliance',
            primary: { figure: 'Pass', label: 'CA AB 488', status: 'Clear' },
          },
        },
      }),
    );

    expect(converted.defaultPage).toBe('finances');
    expect(converted.pages.map((p) => p.page)).toEqual(['finances', 'verification']);
    expect(converted.pages[0]?.cards[0]?.popupSpec.stencil).toBe('ledger');
    expect(converted.pages[0]?.cards[0]?.links[0]?.targetPage).toBe('verification');
  });
});
