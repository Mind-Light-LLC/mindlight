import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { BodyOfKnowledgeModel } from './useBodyOfKnowledge';
import type { BokEntitySection } from './bokEntityTypes';
import type { BokSection } from './bokSections';

const EMPTY_PROFILE = {
  name: null,
  tagline: null,
  lede: null,
  logoUrl: null,
  verified: false,
  infobox: [],
};

const factSections: BokSection[] = [
  {
    id: 'identity',
    heading: 'Who we are',
    blurb: 'Basics.',
    facts: [{ label: 'Mission', value: 'Verified light.', source: 'mission_ledger' }],
  },
];

const entitySections: BokEntitySection[] = [
  {
    id: 'identity',
    heading: 'Who we are',
    blurb: 'Basics.',
    entities: [
      {
        id: 'identity:mission',
        kind: 'identity',
        title: 'Mission',
        subtitle: null,
        blurb: 'Verified light.',
        imageUrl: null,
        fields: [{ label: 'Mission', value: 'Verified light.' }],
        source: 'mission_ledger',
        matchKey: null,
        memoryIds: [],
      },
    ],
  },
  {
    id: 'people',
    heading: 'The people',
    blurb: 'Staff.',
    entities: [
      {
        id: 'person:t1',
        kind: 'person',
        title: 'Ada Iyer',
        subtitle: 'Program Director',
        blurb: 'Runs the canopy work.',
        imageUrl: null,
        fields: [
          { label: 'Position', value: 'Program Director' },
          { label: 'About them', value: 'Runs the canopy work.' },
        ],
        source: 'team',
        matchKey: 'Ada Iyer',
        memoryIds: ['mem-ada'],
      },
    ],
  },
  { id: 'programs', heading: 'Programs', blurb: 'Programs you run.', entities: [] },
  {
    id: 'working',
    heading: 'Working with Phil',
    blurb: 'How you like Phil to help.',
    entities: [
      {
        id: 'note:mem-note',
        kind: 'note',
        title: 'When I ask, format the reply as a numbered list.',
        subtitle: null,
        blurb: 'When I ask, format the reply as a numbered list.',
        imageUrl: null,
        fields: [{ label: 'Note', value: 'When I ask, format the reply as a numbered list.' }],
        source: 'memory',
        provenance: 'provided',
        memoryId: 'mem-note',
        entityVersion: 1,
        matchKey: null,
        memoryIds: ['mem-note'],
      },
    ],
  },
];

const model: { current: BodyOfKnowledgeModel } = {
  current: {
    loading: false,
    sections: factSections,
    entitySections,
    profile: EMPTY_PROFILE,
    approvedEntries: [
      {
        id: 'mem-ada',
        status: 'approved',
        content: 'Ada Iyer prefers morning check-ins.',
        provided_or_inferred: 'provided',
      },
      {
        id: 'mem-note',
        status: 'approved',
        content: 'When I ask, format the reply as a numbered list.',
        provided_or_inferred: 'provided',
        entity_version: 1,
      },
    ],
    document: null,
    documentLoading: false,
    reloadDocument: vi.fn().mockResolvedValue(undefined),
    reload: vi.fn().mockResolvedValue(undefined),
  },
};

vi.mock('./useBodyOfKnowledge', () => ({
  useBodyOfKnowledge: () => model.current,
}));

vi.mock('./AboutNarrativeCard', () => ({
  AboutNarrativeCard: () => <div data-testid="about-card" />,
}));

vi.mock('@lib/export/pdfHelpers', () => ({ triggerDownload: vi.fn() }));

vi.mock('../hubMutations', () => ({
  hubSaveMemoryCorrection: vi.fn().mockResolvedValue(undefined),
  hubForgetMemory: vi.fn().mockResolvedValue(undefined),
}));

import { BodyOfKnowledgeTab } from './BodyOfKnowledgeTab';
import { hubForgetMemory, hubSaveMemoryCorrection } from '../hubMutations';

function renderTab(canManage = true) {
  render(
    <BodyOfKnowledgeTab
      isOpen
      nonprofitId="org-1"
      canManage={canManage}
      team={[]}
      currentUserId="user-1"
      currentMember={null}
      onExportJsonLd={vi.fn()}
    />,
  );
}

describe('BodyOfKnowledgeTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    model.current = {
      ...model.current,
      loading: false,
      sections: factSections,
      entitySections,
      profile: EMPTY_PROFILE,
    };
  });

  it('renders the About card and a roster of clickable people', () => {
    renderTab();
    expect(screen.getByTestId('about-card')).toBeInTheDocument();
    expect(screen.getByText(/The story you share/)).toBeInTheDocument();
    expect(screen.getByText(/every answer Phil gives cites one of these/)).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText(/Used in:/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /The people/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ada Iyer/ })).toBeInTheDocument();
    expect(screen.getByText('Pick a person, a program, or a note.')).toBeInTheDocument();
  });

  it('opens a memory-first page when a person is clicked', () => {
    renderTab();
    fireEvent.click(screen.getByRole('button', { name: /Ada Iyer/ }));
    expect(screen.getByRole('button', { name: /Ada Iyer/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Mission$/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen.getByRole('article', { name: /Ada Iyer in organizational memory/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('What we remember')).toBeInTheDocument();
    expect(screen.getByText('Ada Iyer prefers morning check-ins.')).toBeInTheDocument();
    expect(screen.getByText('On the record')).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: /Ada Iyer in organizational memory/ }).textContent,
    ).toContain('Program Director');
  });

  it('renders an honest per-section empty state', () => {
    renderTab();
    expect(screen.getByText('Nothing recorded yet.')).toBeInTheDocument();
  });

  it('disables the export menu while loading', () => {
    model.current = { ...model.current, loading: true };
    renderTab();
    expect(screen.getByRole('button', { name: /Export/ })).toBeDisabled();
    expect(screen.getByText('Gathering your organizational knowledge.')).toBeInTheDocument();
  });

  it('shows the overall empty note when no entities exist anywhere', () => {
    model.current = {
      ...model.current,
      loading: false,
      entitySections: entitySections.map((section) => ({ ...section, entities: [] })),
    };
    renderTab();
    expect(screen.getByText(/this page fills in on its own/)).toBeInTheDocument();
  });

  it('names the org and leads with its lede', () => {
    model.current = {
      ...model.current,
      profile: {
        ...EMPTY_PROFILE,
        name: 'Helping Hands',
        lede: 'We run a food bank in Portland.',
        infobox: [{ label: 'EIN', value: '12-3456789' }],
      },
    };
    renderTab();
    expect(screen.getByRole('heading', { name: 'Helping Hands' })).toBeInTheDocument();
    expect(screen.getByText('We run a food bank in Portland.')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: /at a glance/i })).toBeInTheDocument();
    expect(screen.getByText('12-3456789')).toBeInTheDocument();
  });

  it('omits the infobox entirely for an org record we could not load', () => {
    renderTab();
    expect(screen.queryByRole('complementary', { name: /at a glance/i })).not.toBeInTheDocument();
  });

  it('lets an admin edit and forget a note entity', async () => {
    renderTab(true);
    fireEvent.click(
      screen.getByRole('button', { name: /When I ask, format the reply as a numbered list/ }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit this fact' }));
    fireEvent.change(screen.getByLabelText('Edit this fact'), {
      target: { value: 'When I ask, reply in short bullets.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(hubSaveMemoryCorrection).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Forget this fact' }));
    await waitFor(() => expect(hubForgetMemory).toHaveBeenCalled());
  });

  it('hides note edit controls from a non-admin', () => {
    renderTab(false);
    fireEvent.click(
      screen.getByRole('button', { name: /When I ask, format the reply as a numbered list/ }),
    );
    expect(screen.queryByRole('button', { name: 'Edit this fact' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forget this fact' })).not.toBeInTheDocument();
  });
});
