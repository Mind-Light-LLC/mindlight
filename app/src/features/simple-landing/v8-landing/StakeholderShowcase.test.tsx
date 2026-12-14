import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { WorkspaceCardGridSection } from './WorkspaceCardGridSection';

let styleObserver: MutationObserver | null = null;

function sanitizeCssForJsdom(css: string): string {
  if (css.includes('_v8Dock_') || css.includes('_railAccount_')) return '';
  return css.replace(/[^{}]*:focus-visible[^{}]*\{[^}]*\}/g, '');
}

function stripFocusVisibleRules(): void {
  for (const el of document.head.querySelectorAll('style')) {
    const css = el.textContent ?? '';
    if (
      css.includes('_v8Dock_') ||
      css.includes('_railAccount_') ||
      css.includes(':focus-visible')
    ) {
      el.textContent = sanitizeCssForJsdom(css);
    }
  }
}

describe('StakeholderShowcase 6-role homepage V8 workspace switcher', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }),
    );
    stripFocusVisibleRules();
    styleObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const target = m.target instanceof Element ? m.target : m.target.parentElement;
        const css = target?.textContent ?? '';
        if (
          target?.tagName === 'STYLE' &&
          (css.includes('_v8Dock_') ||
            css.includes('_railAccount_') ||
            css.includes(':focus-visible'))
        ) {
          target.textContent = sanitizeCssForJsdom(css);
        } else {
          stripFocusVisibleRules();
        }
      }
    });
    styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
  });

  afterEach(() => {
    styleObserver?.disconnect();
    styleObserver = null;
    vi.unstubAllGlobals();
  });

  it('renders the 6-stakeholder switcher bar defaulting to Nonprofit with keyboard navigation and role CTAs', async () => {
    render(<WorkspaceCardGridSection reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    const roleTablist = screen.getByRole('tablist', { name: 'Stakeholder workspace roles' });
    const roleNames = [
      'Nonprofit',
      'Board Member',
      'Foundation',
      'Corporate Impact',
      'Donor & Volunteer',
      'Mind Light Pass',
    ];
    for (const label of roleNames) {
      expect(within(roleTablist).getByRole('tab', { name: label })).toBeInTheDocument();
    }

    const nonprofitTab = within(roleTablist).getByRole('tab', { name: 'Nonprofit' });
    expect(nonprofitTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('showcase-role-cta')).toHaveAttribute('href', '/onboarding');
    expect((await screen.findAllByText('Oak Street Community Center')).length).toBeGreaterThan(0);

    fireEvent.keyDown(nonprofitTab, { key: 'ArrowRight' });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(within(roleTablist).getByRole('tab', { name: 'Board Member' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('showcase-role-cta')).toHaveAttribute(
      'href',
      '/create-account?type=board',
    );
    expect(await screen.findByTestId('stakeholder-stage-board')).toBeInTheDocument();
  });

  it('switches across all 5 non-nonprofit stakeholders driven by STAKEHOLDER_CARD_CATALOG with 1x1/2x1/2x2/4x1 spans and More rail', async () => {
    const { container } = render(<WorkspaceCardGridSection reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    const checks: ReadonlyArray<{
      kind: 'board' | 'foundation' | 'corporate' | 'donor' | 'beneficiary';
      tabLabel: string;
      expectedHref: string;
    }> = [
      { kind: 'board', tabLabel: 'Board Member', expectedHref: '/create-account?type=board' },
      {
        kind: 'foundation',
        tabLabel: 'Foundation',
        expectedHref: '/create-account?type=foundation',
      },
      {
        kind: 'corporate',
        tabLabel: 'Corporate Impact',
        expectedHref: '/create-account?type=corporate',
      },
      { kind: 'donor', tabLabel: 'Donor & Volunteer', expectedHref: '/create-account?type=donor' },
      {
        kind: 'beneficiary',
        tabLabel: 'Mind Light Pass',
        expectedHref: '/create-account?type=beneficiary',
      },
    ];

    for (const item of checks) {
      fireEvent.click(screen.getByTestId(`showcase-role-${item.kind}`));
      await act(async () => {
        await vi.dynamicImportSettled();
      });

      const stage = await screen.findByTestId(`stakeholder-stage-${item.kind}`);
      expect(stage).toBeInTheDocument();
      expect(screen.getByTestId('showcase-role-cta')).toHaveAttribute('href', item.expectedHref);

      const rail = within(stage).getByRole('complementary', {
        name: `${item.tabLabel} workspace navigation`,
      });
      for (const rm of STAKEHOLDER_CARD_CATALOG[item.kind].primaryRooms) {
        expect(within(rail).getByRole('button', { name: rm.label })).toBeInTheDocument();
      }

      const moreBtn = within(rail).getByRole('button', { name: /More \(/i });
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(moreBtn);
      expect(moreBtn).toHaveAttribute('aria-expanded', 'true');
      for (const overflowRm of STAKEHOLDER_CARD_CATALOG[item.kind].moreRooms) {
        expect(within(rail).getByRole('button', { name: overflowRm.label })).toBeInTheDocument();
      }
      expect(container.textContent ?? '').not.toContain('\u2014');
    }

    fireEvent.click(screen.getByTestId('showcase-role-corporate'));
    const corpGrid = await screen.findByTestId('showcase-card-grid');
    const spans = Array.from(corpGrid.querySelectorAll('[data-card-span]')).map((el) =>
      el.getAttribute('data-card-span'),
    );
    expect(spans).toEqual(expect.arrayContaining(['1x1', '2x1', '2x2', '4x1']));
  });

  it('opens CardPopup with Phil Phase 2 staged action review + undo toast, citation drawer, backend lineage, and Start as CTA', async () => {
    render(<WorkspaceCardGridSection reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    fireEvent.click(screen.getByTestId('showcase-role-corporate'));
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Open Matches staged' }));

    const popup = await screen.findByTestId('showcase-card-popup');
    expect(popup).toHaveTextContent('Oak Street Community Services');
    expect(popup).toHaveTextContent('$2,500 staged');

    const lineage = screen.getByTestId('showcase-backend-lineage');
    expect(lineage).toHaveTextContent('@api/clearinghouse');
    expect(lineage).toHaveTextContent('clearinghouse-orchestrate');
    expect(lineage).toHaveTextContent('team_volunteer_shift_holds');
    expect(lineage).toHaveTextContent('Active members on both sides of an active workspace grant');

    const popupCta = screen.getByTestId('popup-start-as-role');
    expect(popupCta).toHaveTextContent('Start as Corporate Impact');
    expect(popupCta).toHaveAttribute('href', '/create-account?type=corporate');

    fireEvent.click(within(popup).getByRole('button', { name: /Cite \[hold:sat-pantry-15\]/i }));
    const citationDrawer = await screen.findByTestId('phil-citation-drawer');
    expect(citationDrawer).toHaveTextContent('team_volunteer_shift_holds');
    fireEvent.click(within(citationDrawer).getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: /Review Staged Action in Phil/i }));
    const reviewOverlay = await screen.findByTestId('phil-action-review-overlay');
    expect(reviewOverlay).toHaveTextContent('Approve 15-Spot Shift Hold + $2,500 Team Match');
    fireEvent.click(within(reviewOverlay).getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByTestId('phil-undo-toast')).toBeInTheDocument();
    expect(await screen.findByText('Verified in Record')).toBeInTheDocument();
  });

  it('supports + New workspace GenesisSheet Describe and CSV Store column inference with Phil CSV Mapper', async () => {
    render(<WorkspaceCardGridSection reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    fireEvent.click(screen.getByTestId('showcase-role-foundation'));
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    fireEvent.click(await screen.findByTestId('showcase-new-workspace-btn'));
    const sheet = await screen.findByTestId('showcase-genesis-sheet');
    const nameInput = within(sheet).getByLabelText('Workspace name');
    fireEvent.change(nameInput, { target: { value: 'Winter Food Access Cohort' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add workspace' }));

    await waitFor(() => expect(screen.queryByTestId('showcase-genesis-sheet')).toBeNull());
    expect(
      screen.getByRole('heading', { level: 3, name: 'Winter Food Access Cohort' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('showcase-new-workspace-btn'));
    const csvTab = await screen.findByRole('tab', { name: 'CSV Store' });
    fireEvent.click(csvTab);

    const inferenceBox = await screen.findByTestId('genesis-csv-inference');
    expect(inferenceBox).toHaveTextContent('Inferred 4 columns · 3 sanitized rows');
    expect(inferenceBox).toHaveTextContent('Award (currency)');

    fireEvent.click(within(inferenceBox).getByRole('button', { name: 'Map Columns with Phil' }));
    expect(await screen.findByTestId('phil-csv-mapping-modal')).toBeInTheDocument();
  });
});
