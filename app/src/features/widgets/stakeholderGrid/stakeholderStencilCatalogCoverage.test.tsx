import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_SIZE_SPANS,
  STAKEHOLDER_CARD_CATALOG,
  STAKEHOLDER_CHART_VARIANTS,
  STAKEHOLDER_STENCIL_KINDS,
  WORKSPACE_STAKEHOLDER_KINDS,
  resolveCardStencil,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import { StakeholderCardFace } from './StakeholderCardFace';
import { StakeholderWorkspaceSurface } from './StakeholderWorkspaceSurface';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { resolveCardEmptyPosture } from './stakeholderRecordRows';
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { buildTestOrgSampleBundle } from './testOrgSampleBundles';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

const EXTERNAL_KINDS = WORKSPACE_STAKEHOLDER_KINDS.filter((k) => k !== 'nonprofit');

interface Placement {
  readonly kind: WorkspaceStakeholderKind;
  readonly roomIconName: (typeof STAKEHOLDER_CARD_CATALOG)['board']['primaryRooms'][number]['iconName'];
  readonly card: StakeholderCardDefinition;
}

function collectExternalPlacements(): Placement[] {
  const out: Placement[] = [];
  for (const kind of EXTERNAL_KINDS) {
    const entry = STAKEHOLDER_CARD_CATALOG[kind];
    for (const room of [...entry.primaryRooms, ...entry.moreRooms]) {
      for (const card of room.cards) {
        out.push({ kind, roomIconName: room.iconName, card });
      }
    }
  }
  return out;
}

function installDesktopMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('stakeholderStencilCatalogCoverage (118-slot matrix)', () => {
  beforeEach(() => {
    installDesktopMatchMedia();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 118 external placements ready with matching stencils across all 10 stencils and 8 chart variants', () => {
    const placements = collectExternalPlacements();
    expect(placements).toHaveLength(118);

    const seenStencils = new Set<string>();
    const seenChartVariants = new Set<string>();
    const bundles = new Map(
      EXTERNAL_KINDS.map((kind) => [
        kind,
        buildTestOrgSampleBundle(kind, 'mind-light-test-nonprofit', 'Mind Light Test Nonprofit'),
      ]),
    );

    for (const { kind, roomIconName, card } of placements) {
      const bundle = bundles.get(kind)!;
      const data = deriveStakeholderCardData(card, bundle);
      const spec = resolveCardStencil(card);

      const { container, unmount } = render(
        <StakeholderCardFace
          card={card}
          kind={kind}
          roomIconName={roomIconName}
          sizeSpan={card.defaultSpan}
          data={data}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );

      const article = screen.getByTestId(`stakeholder-card-${card.key}`);
      expect(article).toHaveAttribute('data-state', 'ready');
      expect(article).toHaveAttribute('data-span', card.defaultSpan);
      expect(container.querySelector(`[data-stencil-kind="${spec.kind}"]`)).not.toBeNull();
      expect(article.textContent ?? '').not.toContain('\u2014');
      expect((article.textContent ?? '').trim().length).toBeGreaterThan(0);

      seenStencils.add(spec.kind);
      if (spec.kind === 'chart') {
        seenChartVariants.add(spec.variant);
      }
      unmount();
    }

    for (const s of STAKEHOLDER_STENCIL_KINDS) {
      expect(seenStencils.has(s), `Missing rendered stencil: ${s}`).toBe(true);
    }
    for (const v of STAKEHOLDER_CHART_VARIANTS) {
      expect(seenChartVariants.has(v), `Missing rendered chart variant: ${v}`).toBe(true);
    }
  });

  it('supports all 4 spans (1x1, 2x1, 2x2, 4x1) and enforces sankey/gantt/meters plot-fit and setup start rules', () => {
    const placements = collectExternalPlacements();
    const pick = (key: string) => placements.find((p) => p.card.key === key)!;

    const representativeKeys = [
      'fnd-zero-pii-attestation',
      'approve-tranche',
      'site-visit-notes',
      'rfp-list',
      'fnd-upcoming-visit-docket',
      'board-ab488-standing',
      'grantee-room',
      'fnd-payout-pace',
      'custom-workspaces',
      'portfolio-overview',
      'board-public-support-test',
      'board-runway-kpi',
      'board-financials',
      'verify-drawdowns',
      'board-990-ratio-kpi',
      'impact-proof-export',
      'board-restricted-covenants',
    ];

    const bundles = new Map(
      EXTERNAL_KINDS.map((kind) => [
        kind,
        buildTestOrgSampleBundle(kind, 'mind-light-test-nonprofit', 'Mind Light Test Nonprofit'),
      ]),
    );

    const expectedSizeClass = {
      '1x1': '1x1',
      '2x1': 'wide',
      '2x2': 'large',
      '4x1': 'wide',
    } as const;

    for (const key of representativeKeys) {
      const { kind, roomIconName, card } = pick(key);
      const data = deriveStakeholderCardData(card, bundles.get(kind)!);
      const spec = resolveCardStencil(card);

      for (const span of CARD_SIZE_SPANS) {
        const { container, unmount } = render(
          <StakeholderCardFace
            card={card}
            kind={kind}
            roomIconName={roomIconName}
            sizeSpan={span}
            data={data}
            arranging={false}
            onOpenCard={vi.fn()}
            onOpenCitation={vi.fn()}
            onEmptyAction={vi.fn()}
            onChangeSpan={vi.fn()}
            onHideCard={vi.fn()}
          />,
        );

        const face = container.querySelector(`[data-stencil="${spec.kind}"]`);
        expect(face).not.toBeNull();
        expect(face).toHaveAttribute('data-size', expectedSizeClass[span]);

        if (key === 'impact-proof-export') {
          const sankeyEl = container.querySelector('[data-variant="sankey"]');
          const compactSankeyEl = container.querySelector('[data-variant="sankey-compact"]');
          if (span === '2x2') {
            expect(sankeyEl).not.toBeNull();
            expect(compactSankeyEl).toBeNull();
          } else {
            expect(sankeyEl).toBeNull();
            expect(compactSankeyEl).toHaveAttribute('data-compact-flow', 'true');
          }
        }
        if (key === 'board-restricted-covenants') {
          const ganttEl = container.querySelector('[data-variant="gantt"]');
          if (span === '1x1') expect(ganttEl).toBeNull();
          else expect(ganttEl).not.toBeNull();
        }
        if (key === 'verify-drawdowns') {
          const metersEl = container.querySelector('[data-variant="meters"]');
          if (span === '1x1') expect(metersEl).toBeNull();
          else expect(metersEl).not.toBeNull();
        }
        if (key === 'custom-workspaces') {
          expect(container.querySelector('[data-weight="solid"]')).not.toBeNull();
        }
        unmount();
      }
    }
  });

  it('enforces summary totals-only redaction and Guardrail #2 (zero personal names) across all 118 placements', () => {
    const placements = collectExternalPlacements();
    const bundles = new Map(
      EXTERNAL_KINDS.map((kind) => [
        kind,
        buildTestOrgSampleBundle(kind, 'mind-light-test-nonprofit', 'Mind Light Test Nonprofit'),
      ]),
    );

    const PRIVATE_NAME = 'ConfidentialPersonXYZ';
    const PRIVATE_NOTE = 'SecretCaseNoteABC';
    const basePlacement = placements.find((p) => p.card.key === 'fnd-zero-pii-attestation')!;
    const baseData = deriveStakeholderCardData(
      basePlacement.card,
      bundles.get(basePlacement.kind)!,
    );

    const sensitivePayloads: StakeholderStencilPayload[] = [
      { kind: 'figure', value: { display: '$10K' }, line: PRIVATE_NOTE },
      {
        kind: 'actions',
        total: 1,
        unit: 'item',
        items: [{ id: 'a', title: PRIVATE_NAME }],
        zeroLine: 'None',
      },
      {
        kind: 'feed',
        entries: [{ id: 'f', title: PRIVATE_NOTE, at: '2026-12-06T00:00:00Z', when: 'Dec 6' }],
        span: '7d',
        zeroLine: 'None',
      },
      {
        kind: 'pipeline',
        stages: [{ id: 's', label: 'Open', count: 1 }],
        line: PRIVATE_NOTE,
        zeroLine: 'None',
      },
      {
        kind: 'calendar',
        week: [],
        entries: [{ id: 'c', title: PRIVATE_NAME, date: '2026-12-10', when: 'Thu' }],
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$10K' },
        line: PRIVATE_NOTE,
        plot: { variant: 'spark', points: [1, 2] },
        plotLabel: 'Trend',
        zeroLine: 'None',
      },
      {
        kind: 'checklist',
        done: 1,
        total: 1,
        items: [{ id: 'k', title: PRIVATE_NOTE, state: 'done' }],
        zeroLine: 'None',
      },
      {
        kind: 'roster',
        total: 1,
        unit: 'seat',
        members: [
          { id: 'r', title: PRIVATE_NAME, kind: 'person', status: { label: 'OK', tone: 'ok' } },
        ],
        byStatus: [{ label: 'Active', tone: 'ok', count: 1 }],
        zeroLine: 'None',
      },
      { kind: 'goal', value: { display: '50%' }, target: '100%', pct: 50, line: PRIVATE_NOTE },
      {
        kind: 'setup',
        title: 'Setup',
        message: PRIVATE_NOTE,
        startLabel: 'Start',
        steps: [{ label: PRIVATE_NAME, done: false }],
      },
    ];

    for (const payload of sensitivePayloads) {
      const { container, unmount } = render(
        <StakeholderCardFace
          card={basePlacement.card}
          kind={basePlacement.kind}
          roomIconName={basePlacement.roomIconName}
          sizeSpan="2x2"
          visibility="summary"
          data={{ ...baseData, stencilPayload: payload }}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      const text = container.textContent ?? '';
      expect(text).not.toContain(PRIVATE_NAME);
      expect(text).not.toContain(PRIVATE_NOTE);
      unmount();
    }

    for (const { kind, roomIconName, card } of placements) {
      const data = deriveStakeholderCardData(card, bundles.get(kind)!);
      const { container, unmount } = render(
        <StakeholderCardFace
          card={card}
          kind={kind}
          roomIconName={roomIconName}
          sizeSpan={card.defaultSpan}
          visibility="summary"
          data={data}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      const text = container.textContent ?? '';
      expect(text).not.toContain('Maya Lin');
      expect(text).not.toContain('Alex Rivera');
      expect(text).not.toContain('Sam Patel');
      unmount();
    }
  });

  it('renders all 5 non-ready states (loading, error, not-connected, empty, stale + tight 1-row)', () => {
    const placements = collectExternalPlacements();
    const fndCard = placements.find((p) => p.card.key === 'fnd-payout-pace')!;
    const readyData = deriveStakeholderCardData(
      fndCard.card,
      buildTestOrgSampleBundle('foundation', 'np-1', 'Test Org'),
    );
    const onRetry = vi.fn();
    const onEmptyAction = vi.fn();

    const { rerender } = render(
      <StakeholderCardFace
        card={fndCard.card}
        kind="foundation"
        roomIconName={fndCard.roomIconName}
        sizeSpan="2x1"
        data={{ ...readyData, cardState: 'loading' }}
        arranging={false}
        onRetry={onRetry}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${fndCard.card.key}`)).toHaveAttribute(
      'data-state',
      'loading',
    );

    rerender(
      <StakeholderCardFace
        card={fndCard.card}
        kind="foundation"
        roomIconName={fndCard.roomIconName}
        sizeSpan="2x1"
        data={{ ...readyData, cardState: 'error', errorMessage: 'Upstream timeout' }}
        arranging={false}
        onRetry={onRetry}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${fndCard.card.key}`)).toHaveAttribute(
      'data-state',
      'error',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Upstream timeout');
    fireEvent.click(screen.getByTestId(`error-retry-${fndCard.card.key}`));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const notConnectedKeys = [
      'connections',
      'csr-pool',
      'corp-slack-bot-feed',
      'pass-balance',
      'donor-imessage-commands',
    ];
    for (const key of notConnectedKeys) {
      const p = placements.find((item) => item.card.key === key)!;
      expect(resolveCardEmptyPosture(p.card)).toBe('Not connected');
      const emptyData = deriveStakeholderCardData(p.card, EMPTY_STAKEHOLDER_BUNDLE);
      const { unmount } = render(
        <StakeholderCardFace
          card={p.card}
          kind={p.kind}
          roomIconName={p.roomIconName}
          sizeSpan={p.card.defaultSpan}
          data={emptyData}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={onEmptyAction}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(screen.getByTestId(`stakeholder-card-${key}`)).toHaveAttribute(
        'data-state',
        'not-connected',
      );
      expect(screen.getByTestId(`empty-door-${key}`)).toBeInTheDocument();
      expect(screen.getByTestId(`empty-status-${key}`)).toHaveTextContent('Not connected');
      expect(screen.queryByTestId(`empty-action-${key}`)).toBeNull();
      expect(screen.queryByRole('button', { name: p.card.emptyState.actionLabel })).toBeNull();
      unmount();
    }
    expect(onEmptyAction).not.toHaveBeenCalled();

    const recordedEmptyKeys = ['board-runway-kpi', 'rfp-list', 'track-assistance-claim'];
    for (const key of recordedEmptyKeys) {
      const p = placements.find((item) => item.card.key === key)!;
      expect(resolveCardEmptyPosture(p.card)).toBe('Not recorded');
      const emptyData = deriveStakeholderCardData(p.card, EMPTY_STAKEHOLDER_BUNDLE);
      const { unmount } = render(
        <StakeholderCardFace
          card={p.card}
          kind={p.kind}
          roomIconName={p.roomIconName}
          sizeSpan={p.card.defaultSpan}
          data={emptyData}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={onEmptyAction}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(screen.getByTestId(`stakeholder-card-${key}`)).toHaveAttribute('data-state', 'empty');
      expect(screen.getByTestId(`empty-door-${key}`)).toBeInTheDocument();
      expect(screen.getByTestId(`empty-status-${key}`)).toHaveTextContent('Not recorded');
      expect(screen.queryByTestId(`empty-action-${key}`)).toBeNull();
      expect(screen.queryByRole('button', { name: p.card.emptyState.actionLabel })).toBeNull();
      unmount();
    }

    const feedCard = placements.find((p) => p.card.key === 'site-visit-notes')!;
    const feedData = deriveStakeholderCardData(
      feedCard.card,
      buildTestOrgSampleBundle('foundation', 'np-1', 'Test Org'),
    );
    const { container: stale2x2, unmount: unmount2x2 } = render(
      <StakeholderCardFace
        card={feedCard.card}
        kind="foundation"
        roomIconName={feedCard.roomIconName}
        sizeSpan="2x2"
        data={feedData}
        stale={{ updated: '10:00 AM', refresh: onRetry }}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${feedCard.card.key}`)).toHaveAttribute(
      'data-state',
      'stale',
    );
    expect(screen.getByTestId('card-stale')).toBeInTheDocument();
    expect(stale2x2.querySelector('[data-tight="true"]')).toBeNull();
    unmount2x2();

    const { container: stale1x1, unmount: unmount1x1 } = render(
      <StakeholderCardFace
        card={fndCard.card}
        kind="foundation"
        roomIconName={fndCard.roomIconName}
        sizeSpan="1x1"
        data={readyData}
        stale={{ updated: '10:00 AM', refresh: onRetry }}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(stale1x1.querySelector('[data-tight="true"]')).not.toBeNull();
    unmount1x1();
  });

  it('applies distinct per-workspace accents and series palette tokens across all 5 external surfaces', () => {
    const css = readFileSync(path.join(__dirname, 'stakeholderPalette.module.css'), 'utf8');
    expect(css).toContain('.palette.palette');
    expect(css).toContain('.cardPalette');
    expect(css).toContain('--wg-s1:');
    expect(css).toContain('--wg-s5:');
    expect(css).toContain("[data-ml-scene='evening']");

    const accents = new Set<string>();
    for (const kind of EXTERNAL_KINDS) {
      const { unmount } = render(
        <StakeholderWorkspaceSurface
          principalKind={kind}
          principalId={`p-${kind}`}
          workspaceScopeId={`scope-${kind}`}
          activeTab="home"
          testOrgPreviewSampleMode
        />,
      );
      const surface = screen.getByTestId('stakeholder-workspace-surface');
      expect(surface).toHaveAttribute('data-stakeholder-kind', kind);
      accents.add(surface.style.getPropertyValue('--v8-accent'));
      unmount();
    }
    expect(accents.size).toBe(5);
  });

  it('redacts canary personal/record strings across all 118 live placements and all 8 chart variants in summary mode', () => {
    const CANARY = 'Alice Johnson';
    const CANARY_SHORT = 'Alice Jo';
    const placements = collectExternalPlacements();
    const ISO = '2026-12-06T18:30:00.000Z';

    const liveCanaryBundles = new Map(
      EXTERNAL_KINDS.map((kind) => {
        const base = buildTestOrgSampleBundle(kind, 'np-canary', CANARY);
        const bundle = {
          ...base,
          previewMetrics: undefined,
          customWorkspaces: base.customWorkspaces.map((w, idx) =>
            idx === 0 ? { ...w, label: `${CANARY} Workspace` } : w,
          ),
          rfps: base.rfps.map((r, idx) =>
            idx === 0 ? { ...r, program_area: `${CANARY} Area` } : r,
          ),
          shiftHolds: base.shiftHolds.map((h, idx) =>
            idx === 0 ? { ...h, shift_title: `${CANARY} Shift` } : h,
          ),
          passAllowances: base.passAllowances.map((p, idx) =>
            idx === 0 ? { ...p, program_label: `${CANARY} Pass` } : p,
          ),
          foundationGms: {
            rfps: base.rfps.map((r, idx) =>
              idx === 0 ? { ...r, program_area: `${CANARY} Area` } : r,
            ),
            submissions: [],
            reviews: [],
            advisedFunds: [],
            awards: [
              {
                id: 'aw-canary',
                foundation_principal_id: 'fnd-1',
                nonprofit_id: 'np-canary',
                rfp_id: base.rfps[0]?.id ?? null,
                submission_id: null,
                advised_fund_id: null,
                tenant_id: 'fnd-1',
                award_number: 'PHF-C1',
                award_title: `${CANARY} Award`,
                award_amount_cents: 120_000_000,
                disbursed_cents: 60_000_000,
                restriction_type: 'program_restricted' as const,
                grant_start_date: '2026-01-01',
                grant_end_date: '2026-12-31',
                status: 'active' as const,
                agreement_signed_at: ISO,
                approved_by: 'u-1',
                accepted_by: 'u-2',
                reporting_requirements: [],
                source_system: 'mindlight',
                source_record_id: null,
                created_at: ISO,
                updated_at: ISO,
                deleted_at: null,
              },
            ],
            tranches: [],
            siteVisits: [],
            clarificationThreads: [],
            granteeProjections: base.granteeProjection ? [base.granteeProjection] : [],
            granteeProfiles: {
              'np-canary': {
                nonprofitId: 'np-canary',
                legalName: `${CANARY} Org`,
                ein: '94-3910422',
                foundationStatus: 'public_charity' as const,
                latestForm990Year: 2025,
                pub78Verified: true,
              },
            },
            budgetLines: [
              {
                categoryLabel: `${CANARY} Line`,
                approvedCents: 100_000,
                actualOrProposedCents: 120_000,
              },
            ],
          },
          corporateCsr: {
            corporateName: 'Acme Corp',
            fiscalYear: 2026,
            policy: base.csrPolicy,
            employees: [
              {
                id: 'emp-canary',
                corporate_principal_id: 'corp-1',
                tenant_id: 'corp-1',
                employee_email: 'alice@example.org',
                display_name: CANARY,
                department: `${CANARY} Dept`,
                annual_match_cap_cents: 500_000,
                matched_ytd_cents: 200_000,
                vto_allowance_hours: 16,
                vto_used_hours: 8,
                is_active: true,
                slack_user_id: 'U1',
                created_at: ISO,
                updated_at: ISO,
                deleted_at: null,
              },
            ],
            matchRequests: [],
            payoutBatches: [],
            volunteerLogs: [],
            shiftHolds: base.shiftHolds,
            partnerOutcomeCount: 120,
          },
        };
        return [kind, bundle] as const;
      }),
    );

    for (const { kind, roomIconName, card } of placements) {
      const data = deriveStakeholderCardData(card, liveCanaryBundles.get(kind)!);
      const { container, unmount } = render(
        <StakeholderCardFace
          card={card}
          kind={kind}
          roomIconName={roomIconName}
          sizeSpan="2x2"
          visibility="summary"
          data={data}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(container.textContent ?? '', `${kind}:${card.key} textContent`).not.toContain(
        CANARY_SHORT,
      );
      const labeled = container.querySelectorAll('[aria-label]');
      labeled.forEach((el) => {
        expect(el.getAttribute('aria-label') ?? '', `${kind}:${card.key} aria-label`).not.toContain(
          CANARY_SHORT,
        );
      });
      unmount();
    }

    const chartPlacement = placements.find((p) => p.card.key === 'portfolio-overview')!;
    const chartBase = deriveStakeholderCardData(
      chartPlacement.card,
      liveCanaryBundles.get('foundation')!,
    );
    const chartCanaryPayloads: StakeholderStencilPayload[] = [
      {
        kind: 'chart',
        headline: { display: '$50K', unit: `${CANARY} unit` },
        line: CANARY,
        plot: { variant: 'donut', rings: [{ id: 'r1', label: CANARY, display: '$50K', pct: 100 }] },
        plotLabel: `${CANARY} donut`,
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '100%', unit: `${CANARY} unit` },
        line: CANARY,
        plot: {
          variant: 'strip',
          parts: [{ id: 's1', label: CANARY, display: '100%', value: 100 }],
        },
        plotLabel: `${CANARY} strip`,
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$100K', unit: `${CANARY} unit` },
        line: CANARY,
        plot: {
          variant: 'sankey',
          flow: {
            src: [[CANARY, 100]],
            mid: [[`${CANARY} Mid`, 100]],
            dst: [[`${CANARY} Dst`, 100]],
            a: [[0, 0, 100]],
            b: [[0, 0, 100]],
          },
        },
        plotLabel: `${CANARY} sankey`,
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '2 lanes', unit: `${CANARY} unit` },
        line: CANARY,
        plot: {
          variant: 'gantt',
          lanes: [
            {
              id: 'g1',
              label: CANARY,
              sublabel: `${CANARY} sub`,
              startPct: 0,
              widthPct: 60,
              tone: 's1',
              amountLabel: '$50K',
            },
          ],
          axis: [CANARY, 'Mid', 'End'],
        },
        plotLabel: `${CANARY} gantt`,
        zeroLine: 'None',
      },
    ];
    for (const payload of chartCanaryPayloads) {
      const { container, unmount } = render(
        <StakeholderCardFace
          card={chartPlacement.card}
          kind="foundation"
          roomIconName={chartPlacement.roomIconName}
          sizeSpan="2x2"
          visibility="summary"
          data={{ ...chartBase, stencilPayload: payload }}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(container.textContent ?? '').not.toContain(CANARY_SHORT);
      container.querySelectorAll('[aria-label]').forEach((el) => {
        expect(el.getAttribute('aria-label') ?? '').not.toContain(CANARY_SHORT);
      });
      unmount();
    }
  });
});
