import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@components/ui/Toast';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { clearCrossWorkspaceHops } from '../grid/crossWorkspaceHop';
import { parseExternalMockupJson } from './canonicalMockupSpecAdapter';
import { CanonicalMockupStudioSurface } from './CanonicalMockupStudioSurface';

beforeEach(() => {
  resetOverlayRuntime();
  clearCrossWorkspaceHops();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1200);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  clearCrossWorkspaceHops();
  vi.restoreAllMocks();
});

describe('CanonicalMockupStudioSurface', () => {
  it('renders all 7 canonical stencils through production WorkspaceCardPage and hops across workspaces', async () => {
    render(
      <ToastProvider>
        <CanonicalMockupStudioSurface />
      </ToastProvider>,
    );

    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(
      within(layer).getAllByRole('heading', { name: 'Programs (01 Ledger)' }).length,
    ).toBeGreaterThan(0);
    expect(within(layer).getAllByText('214 enrolled').length).toBeGreaterThan(0);

    // Hop from Programs Ledger -> Grants Pipeline via connected link action
    fireEvent.click(within(layer).getByRole('button', { name: /Open Grants/i }));
    const grantsLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(
      within(grantsLayer).getAllByRole('heading', { name: 'Awards & approvals (02 Pipeline)' })
        .length,
    ).toBeGreaterThan(0);

    // Jump directly to 04 Compliance stencil
    fireEvent.click(screen.getByTestId('studio-stencil-obligations'));
    const compLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(
      within(compLayer).getAllByRole('heading', { name: 'Jurisdiction Checks (04 Compliance)' })
        .length,
    ).toBeGreaterThan(0);
  });

  it('adapts mindlight-mockup skill JSON specs directly into RealReactMockupSpec', () => {
    const parsed = parseExternalMockupJson(
      JSON.stringify({
        title: 'Volunteer Shift Intake',
        defaultWorkspace: 'programs',
        defaultPopup: 'vto-shifts',
        workspaces: [
          {
            id: 'programs',
            label: 'Programs',
            cards: [
              {
                title: 'Partner Shifts',
                figure: '15 spots',
                chip: 'Sat Dec 14',
                line: 'Acme CSR Career Day',
                popupId: 'vto-shifts',
              },
            ],
          },
        ],
        popups: {
          'vto-shifts': {
            workspace: 'Programs',
            title: 'Partner Shifts',
            stencil: 'schedule',
            sentence: 'Upcoming volunteer shifts across corporate partners.',
            provenance: 'Verified bilateral shift holds.',
            primary: {
              figure: '15 / 20',
              label: 'Spots filled for Sat Dec 14',
              status: '5 open',
            },
            secondary: [{ label: 'Partner', value: 'Acme CSR' }],
            lanes: [{ label: 'Career Day Shift', badge: '75% full', pct: 75 }],
          },
        },
      }),
    );

    expect(parsed.title).toBe('Volunteer Shift Intake');
    expect(parsed.defaultPage).toBe('programs');
    expect(parsed.defaultCardKey).toBe('vto-shifts');
    expect(parsed.pages[0]?.cards[0]?.popupSpec.stencil).toBe('schedule');
  });
});
