import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, ExpandedStencilSurface } from '@features/widgets';
import type {
  CardModule,
  CardSizeClass,
  CardSlot,
  ExpandedStencilContext,
  StencilOpen,
} from '@features/widgets';
import type { OutreachState } from '../../../donor-outreach-log/outreachModel';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { automationsCard, outreachCard, thanksCard } from './cards';
import { OUTREACH_CARDS } from './index';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
  leader: { value: true },
}));
vi.mock('../../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: hooks.leader.value }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));
vi.mock('../../../donor-automations/useDonorAutomations', () => ({
  useDonorAutomations: () => ({
    rules: [
      {
        id: 'r1',
        nonprofit_id: 'np-1',
        name: 'First gifts',
        trigger_kind: 'first_gift',
        trigger_config: {},
        action_kind: 'draft_thank_you',
        action_config: {},
        is_active: true,
        last_evaluated_at: '2026-11-10T11:00:00Z',
        fired_keys: [],
        created_by: 'u-1',
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
    ],
    matchesByRule: { r1: [] },
    donorCount: 3,
    loading: false,
    error: '',
    toggleRule: vi.fn(),
    removeRule: vi.fn(),
  }),
}));

const NOW = new Date('2026-11-10T12:00:00Z');
/** Ada and Bo gave this month and Bo is thanked in Mind Light; Cy gave last year. */
const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 100, received_date: '2026-11-05' },
  {
    id: 'g2',
    donor_name: 'Bo',
    amount: 250,
    received_date: '2026-11-06',
    thanked_at: '2026-11-07',
  },
  { id: 'g3', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
];
const donor = (name: string, lastGift: string, donationIds: string[]) => ({
  id: name.toLowerCase(),
  name,
  giftCount: 1,
  totalGiven: 100,
  firstGift: lastGift,
  lastGift,
  donationIds,
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
});
const DONORS = [
  donor('Ada', '2026-11-05', ['g1']),
  donor('Bo', '2026-11-06', ['g2']),
  donor('Cy', '2025-12-01', ['g3']),
];
const draft = (id: string, subject: string, rule: string | null) => ({
  id,
  kind: 'stewardship',
  kindLabel: 'Donor stewardship note',
  recipient: `${id}@example.org`,
  subject,
  title: 'Outreach draft',
  recipientCount: null,
  audienceLabel: null,
  entityVersion: 1,
  createdAt: '2026-11-08T12:00:00Z',
  origin: rule ? { kind: 'automation', label: rule } : null,
});
/** One draft from the "First gifts" rule and one written by hand wait; one note was sent. */
const WAITING = [draft('w1', 'Thank you, Ada', 'First gifts'), draft('w2', 'Spring appeal', null)];
const SENT = [
  { id: 's1', status: 'sent', statusLabel: 'Sent', occurredAt: NOW.toISOString(), isAgent: false },
];

const importGiving = vi.fn();
const retry = vi.fn();

interface PageProps {
  rows?: unknown[];
  state?: OutreachState;
  children: ReactNode;
}

function Page({ rows = ROWS, state = 'drafts', children }: PageProps) {
  return (
    <DonorsPageProvider value={{ importGiving, outreachState: state, cardKeys: new Set() }}>
      <DonorCardDataProvider nonprofitId="np-1" donations={rows} now={NOW}>
        <DonorPeopleFromCardData retry={retry}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

/** A slot as the grid hands one to a face, at a size class. */
function slotFor(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean },
): CardSlot {
  const size = {
    colSpan: sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
    rowSpan: sizeClass === 'tall' || sizeClass === 'large' ? 2 : 1,
  };
  return {
    card: module.card,
    visibility: opts?.visibility ?? 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    stale: opts?.stale,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function stateOf(module: CardModule, rows: unknown[] = ROWS) {
  const wrapper = ({ children }: { children: ReactNode }) => <Page rows={rows}>{children}</Page>;
  return renderHook(() => module.useCardState(), { wrapper }).result.current;
}

function face(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; stale?: boolean; open?: StencilOpen },
) {
  return render(
    <Page>
      <CardFace
        module={module}
        slot={slotFor(module, sizeClass, opts)}
        open={opts?.open}
        stale={opts?.stale}
      />
    </Page>,
  );
}

function expanded(module: CardModule, state?: OutreachState) {
  const ctx: ExpandedStencilContext = {
    card: module.card,
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    readOnlyActor: false,
  };
  return render(
    <Page state={state}>
      <ExpandedStencilSurface
        stencil={module.expanded!}
        context={ctx}
        title={module.card.title}
        icon={module.icon}
        page={module.card.page}
        motion="settled"
      />
    </Page>,
  );
}

beforeEach(() => {
  hooks.leader.value = true;
  importGiving.mockReset();
  retry.mockReset();
  hooks.donorList.mockReturnValue({
    donors: DONORS,
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  hooks.approvals.mockReturnValue({ items: WAITING, loading: false, error: null });
  hooks.activity.mockReturnValue({ items: SENT, loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
});

describe('outreach cards', () => {
  it('lists the three cards with the groups, sizes and pop-ups from the plan', () => {
    const shape = (module: CardModule) => {
      const { title, group, hasSummaryFace, minSize, maxSize, defaultSize } = module.card;
      const sizes = [minSize, maxSize, defaultSize].map((s) => `${s.colSpan}x${s.rowSpan}`);
      return [title, group, hasSummaryFace, module.popup.size, ...sizes].join(' ');
    };
    expect(OUTREACH_CARDS.map(shape)).toEqual([
      'Outreach donor-detail false wide 2x1 2x2 2x2',
      'Thank-you notes donor-detail false lg 1x1 1x1 1x1',
      'Automations donor-detail false wide 1x1 2x1 1x1',
    ]);
    expect(OUTREACH_CARDS.map((module) => module.card.key)).toEqual([
      'outreach',
      'thanks',
      'automations',
    ]);
    expect(thanksCard.card.fixed).toBe(true);
    for (const module of OUTREACH_CARDS) {
      expect(module.popup.sentence).toMatch(/\.$/);
      expect(module.popup.source).toMatch(/\.$/);
      expect(module.popup.picture).toBeUndefined();
    }
    expect(outreachCard.popup.source).toMatch(/reply rates are not recorded/);
    expect(thanksCard.popup.source).toMatch(/by phone or on paper is not recorded/);
  });

  it("reads Outreach's state from its face model, and Try again re-reads the page", () => {
    expect(stateOf(outreachCard)).toEqual({ status: 'ready' });
    hooks.approvals.mockReturnValue({ items: [], loading: true, error: null });
    expect(stateOf(outreachCard)).toEqual({ status: 'loading' });
    hooks.approvals.mockReturnValue({ items: [], loading: false, error: 'Could not load.' });
    const failed = stateOf(outreachCard);
    expect(failed).toMatchObject({ status: 'error' });
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
    hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
    expect(stateOf(outreachCard)).toMatchObject({
      status: 'empty',
      message: 'Nothing is waiting on approval, and no recent send is recorded.',
      action: { label: 'Import giving history' },
    });
  });

  it('draws Outreach as an actions stencil where Approve is a non-interactive chip, never a write button', () => {
    const open = vi.fn();
    const { unmount } = face(outreachCard, 'large', { open });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('drafts waiting on approval')).toBeInTheDocument();
    expect(screen.getByText('Thank you, Ada')).toBeInTheDocument();
    expect(screen.getByText('Spring appeal')).toBeInTheDocument();
    expect(screen.getAllByText('Approve')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Thank you, Ada/ }));
    expect(open).toHaveBeenCalledWith({ item: 'w1' });
    fireEvent.click(screen.getByRole('button', { name: 'Open outreach' }));
    expect(open).toHaveBeenLastCalledWith(undefined);
    unmount();

    hooks.leader.value = false;
    const { unmount: unmountStaff } = face(outreachCard, 'large', { open });
    expect(screen.getAllByText('Review')).toHaveLength(2);
    unmountStaff();

    const { unmount: unmountSummary } = face(outreachCard, 'wide', {
      visibility: 'summary',
      open,
    });
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Thank you, Ada')).toBeNull();
    unmountSummary();

    hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
    face(outreachCard, 'wide');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('Nothing is waiting on approval.')).toBeInTheDocument();
  });

  it('opens the Outreach expanded creator-studio on the state the address asked for', () => {
    const { unmount } = expanded(outreachCard, 'waiting');
    expect(screen.getByText('2 waiting')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve and send' })).toBeInTheDocument();
    unmount();
    expanded(outreachCard, 'sent');
    expect(screen.getByText('Sent log')).toBeInTheDocument();
  });

  it('counts the thank-yous Today lists, and opens that expanded action queue', () => {
    expect(stateOf(thanksCard)).toEqual({ status: 'ready' });
    // Ada's gift is not thanked yet; Bo's is thanked in Mind Light; Cy gave last year.
    const { unmount } = face(thanksCard, '1x1');
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('recent giver not yet thanked in Mind Light')).toBeInTheDocument();
    expect(screen.getByText('Waiting on you')).toBeInTheDocument();
    unmount();
    expanded(thanksCard);
    expect(screen.getByText('1 to thank')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
  });

  it('counts a gift as thanked only once Mind Light records it, and needs gifts to count', () => {
    const thanked = ROWS.map((row) => ({ ...row, thanked_at: '2026-11-09' }));
    const ctx: ExpandedStencilContext = {
      card: thanksCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    render(
      <Page rows={thanked}>
        <CardFace module={thanksCard} slot={slotFor(thanksCard, '1x1')} />
        <ExpandedStencilSurface
          stencil={thanksCard.expanded!}
          context={ctx}
          title={thanksCard.card.title}
          icon={thanksCard.icon}
          page={thanksCard.card.page}
          motion="settled"
        />
      </Page>,
    );
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('No recent gift is waiting on a thank-you.')).toBeInTheDocument();
    expect(
      screen.getByText('Every recent gift has been thanked in Mind Light.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Thanked in Mind Light')).toBeInTheDocument();
    expect(screen.queryByText('Waiting on you')).toBeNull();
    const empty = stateOf(thanksCard, []);
    expect(empty).toMatchObject({ status: 'empty', action: { label: 'Import giving history' } });
    if (empty.status === 'empty') empty.action?.onClick();
    expect(importGiving).toHaveBeenCalledTimes(1);
    hooks.donorList.mockReturnValue({
      donors: DONORS,
      loading: false,
      error: 'timeout',
      contactsTruncated: false,
    });
    expect(stateOf(thanksCard)).toEqual({ status: 'ready' });
  });

  it('draws Automations through actions stencil and opens the rules creator-studio', () => {
    expect(stateOf(automationsCard)).toEqual({ status: 'ready' });
    const open = vi.fn();
    const { unmount } = face(automationsCard, 'wide', { open });
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('draft from your rules, waiting on approval')).toBeInTheDocument();
    expect(screen.getByText('Thank you, Ada')).toBeInTheDocument();
    expect(screen.getByText('First gifts')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thank you, Ada/ }));
    expect(open).toHaveBeenCalledWith({ item: 'w1' });
    unmount();

    const { unmount: unmountStale } = face(automationsCard, '1x1', { stale: true });
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.queryByText('Thank you, Ada')).toBeNull();
    unmountStale();

    expanded(automationsCard);
    expect(screen.getByText('1 active')).toBeInTheDocument();
    expect(screen.getByText('Stewardship rule')).toBeInTheDocument();
  });

  it('holds Automations at loading, failed with Try again, or empty with the importer', () => {
    hooks.approvals.mockReturnValue({ items: [], loading: true, error: null });
    expect(stateOf(automationsCard)).toEqual({ status: 'loading' });
    hooks.approvals.mockReturnValue({ items: [], loading: false, error: 'Could not load.' });
    expect(stateOf(automationsCard)).toMatchObject({ status: 'error' });
    hooks.approvals.mockReturnValue({ items: WAITING, loading: false, error: null });
    expect(stateOf(automationsCard, [])).toMatchObject({
      status: 'empty',
      message: 'No gifts are recorded yet, so your rules have nobody to act on.',
      action: { label: 'Import giving history' },
    });
  });
});
