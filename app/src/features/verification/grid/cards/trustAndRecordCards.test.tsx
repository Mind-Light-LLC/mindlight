import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  cardSize,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture, fixtureFact } from '../data/compliancePageFixture';
import { ComplianceCardDoorsProvider } from './postureCards';
import {
  GO_LIVE_CARD,
  ORGANIZATION_CARD,
  SETTINGS_ORG_PROFILE_TAB,
  VERIFICATION_CARD,
  goLiveSummary,
} from './trustAndRecordCards';

const STRESS_ORG =
  'Metropolitan Community Housing & Regional Food Security Coalition of Northern California';

function makeSlot(
  card: CardSlot['card'],
  sizeClass: CardSlot['sizeClass'] = 'wide',
  overrides: Partial<CardSlot> = {},
): CardSlot {
  const size =
    sizeClass === '1x1' ? cardSize(1, 1) : sizeClass === 'large' ? cardSize(2, 2) : cardSize(2, 1);
  return {
    card,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
    ...overrides,
  };
}

function makeExpandedContext(
  card: CardSlot['card'],
  overrides: Partial<ExpandedStencilContext> = {},
): ExpandedStencilContext {
  return {
    card,
    page: 'verification',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...overrides,
  };
}

describe('trustAndRecordCards', () => {
  it('computes Go live summary across locked, loading, failed, unlocked, and live states', () => {
    const base = compliancePageFixture();
    expect(goLiveSummary(base).headline).toBe('Locked until verified');

    const unlocked = compliancePageFixture({
      orgVerified: true,
      nonprofit: { allow_donations: true, charges_enabled: true },
      mapPresence: { is_published: true },
    });
    expect(goLiveSummary(unlocked)).toMatchObject({
      headline: '2 of 2 gates live',
      pill: 'Live',
      ok: true,
      isError: false,
    });

    const loadingListing = compliancePageFixture({
      orgVerified: true,
      reads: { ...unlocked.reads, listing: { state: 'loading', error: null } },
    });
    expect(goLiveSummary(loadingListing).headline).toBe('Checking listing');

    const failedListing = compliancePageFixture({
      orgVerified: true,
      reads: { ...unlocked.reads, listing: { state: 'failed', error: 'Map check timed out.' } },
    });
    expect(goLiveSummary(failedListing)).toMatchObject({
      headline: 'Listing check failed',
      isError: true,
      detail: 'Map check timed out.',
    });
  });

  it('renders Verification and Go live closed checklist stencils', () => {
    expect(VERIFICATION_CARD.stencil?.kind).toBe('checklist');
    expect(GO_LIVE_CARD.stencil?.kind).toBe('checklist');

    const verifiedData = compliancePageFixture({
      orgVerified: true,
      mapPresence: { is_published: true },
    });
    const openSpy = vi.fn();
    render(
      <CompliancePageDataValue value={verifiedData}>
        <CardFace
          module={VERIFICATION_CARD}
          slot={makeSlot(VERIFICATION_CARD.card, 'large')}
          open={openSpy}
        />
      </CompliancePageDataValue>,
    );
    expect(screen.getByText('Your identity')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Your identity/i }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'identity' });
  });

  it('renders Verification expanded dossier-split with zero bubble overflow and summary redaction', () => {
    expect(VERIFICATION_CARD.expanded?.kind).toBe('dossier-split');
    expect(VERIFICATION_CARD.expanded?.shape).toBe('wide');
    expect(VERIFICATION_CARD.Popup).toBeUndefined();

    const data = compliancePageFixture({
      orgVerified: false,
      nonprofit: { id: 'org-fixture', name: STRESS_ORG, ein: '12-3456789' },
      identity: {
        email: 'director@long-organization-domain.org',
        emailVerified: true,
        phone: '555-0100',
        phoneVerified: true,
      },
    });

    const { rerender } = render(
      <CompliancePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={VERIFICATION_CARD.expanded!}
          context={makeExpandedContext(VERIFICATION_CARD.card, {
            initialFilter: { item: 'organization' },
          })}
          title={VERIFICATION_CARD.card.title}
          icon={VERIFICATION_CARD.icon}
          page="verification"
          motion="settled"
        />
      </CompliancePageDataValue>,
    );

    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(screen.getByTestId('expanded-dossier-split')).toBeInTheDocument();
    assertZeroBubbleOverflow(layer);
    expect(screen.getByRole('button', { name: 'Run IRS BMF check' })).toBeInTheDocument();

    rerender(
      <CompliancePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={VERIFICATION_CARD.expanded!}
          context={makeExpandedContext(VERIFICATION_CARD.card, { visibility: 'summary' })}
          title={VERIFICATION_CARD.card.title}
          icon={VERIFICATION_CARD.icon}
          page="verification"
          motion="settled"
        />
      </CompliancePageDataValue>,
    );
    expect(screen.queryByText('director@long-organization-domain.org')).toBeNull();
  });

  it('renders Go live expanded media-gallery with confirm prompt and zero bubble overflow', () => {
    expect(GO_LIVE_CARD.expanded?.kind).toBe('media-gallery');
    expect(GO_LIVE_CARD.expanded?.shape).toBe('wide');
    expect(GO_LIVE_CARD.Popup).toBeUndefined();

    const data = compliancePageFixture({
      orgVerified: true,
      nonprofit: {
        id: 'org-fixture',
        name: STRESS_ORG,
        allow_donations: false,
        charges_enabled: true,
      },
      mapPresence: { is_published: false },
    });

    render(
      <CompliancePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={GO_LIVE_CARD.expanded!}
          context={makeExpandedContext(GO_LIVE_CARD.card)}
          title={GO_LIVE_CARD.card.title}
          icon={GO_LIVE_CARD.icon}
          page="verification"
          motion="settled"
        />
      </CompliancePageDataValue>,
    );

    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    assertZeroBubbleOverflow(layer);

    fireEvent.click(within(layer).getByRole('button', { name: 'Publish on map' }));
    expect(
      screen.getByRole('group', { name: `Publish ${STRESS_ORG} on the public nonprofit map?` }),
    ).toBeInTheDocument();
  });

  it('renders Organization expanded dossier-split with zero bubble overflow and profile door', () => {
    expect(ORGANIZATION_CARD.expanded?.kind).toBe('dossier-split');
    expect(ORGANIZATION_CARD.expanded?.shape).toBe('wide');
    expect(ORGANIZATION_CARD.Popup).toBeUndefined();

    const onOpenSurface = vi.fn();
    const collapse = vi.fn();
    const data = compliancePageFixture({
      orgRecordVisible: true,
      nonprofit: { id: 'org-fixture', name: STRESS_ORG, ntee_code: 'A20' },
      orgFacts: [
        fixtureFact('identity.legal_form', 'nonprofit_corporation'),
        fixtureFact('identity.tax_status@US', '501(c)(3)'),
      ],
    });

    render(
      <CompliancePageDataValue value={data}>
        <ComplianceCardDoorsProvider value={{ initialObligationsTab: 'filing', onOpenSurface }}>
          <ExpandedStencilSurface
            stencil={ORGANIZATION_CARD.expanded!}
            context={makeExpandedContext(ORGANIZATION_CARD.card, { collapse })}
            title={ORGANIZATION_CARD.card.title}
            icon={ORGANIZATION_CARD.icon}
            page="verification"
            motion="settled"
          />
        </ComplianceCardDoorsProvider>
      </CompliancePageDataValue>,
    );

    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(screen.getByTestId('expanded-dossier-split')).toBeInTheDocument();
    assertZeroBubbleOverflow(layer);

    fireEvent.click(screen.getByRole('button', { name: 'Open org profile' }));
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(onOpenSurface).toHaveBeenCalledWith(SETTINGS_ORG_PROFILE_TAB);
  });
});
