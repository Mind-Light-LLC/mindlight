import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilV3ActivityBlock, PhilV3Block } from '@/types/philV3Envelope';
import { PhilActivityBlock, activityRecordTarget, formatActivityTime } from './PhilActivityBlock';

const { dispatchNav } = vi.hoisted(() => ({ dispatchNav: vi.fn() }));
vi.mock('@lib/dashboardNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lib/dashboardNavigation')>()),
  dispatchDashboardTabNavigation: dispatchNav,
}));

const APP_ID = '3f2b8c1e-4d5a-4b6c-8e7f-9a0b1c2d3e4f';

function mariaBlock(overrides: Partial<PhilV3ActivityBlock> = {}): PhilV3ActivityBlock {
  return {
    kind: 'activity',
    person: { name: 'Maria Chen', role: 'Grants Manager', initials: 'MC', profileId: 'p-1' },
    span: { label: 'Today, 9:12 to 11:40 AM' },
    items: [
      {
        at: '2026-12-10T10:05:00',
        verb: 'Raised the request on',
        object: 'Hartwell budget',
        workspace: 'grants',
        changes: [{ field: 'Request amount', before: '$40,000', after: '$45,000' }],
        record: {
          entityType: 'grant_application',
          entityId: APP_ID,
          sourceRowId: 'audit-7',
          label: 'Hartwell application',
        },
      },
      {
        at: '2026-12-10T09:12:00',
        verb: 'Uploaded',
        object: '2025 audited financials',
        workspace: 'finances',
      },
      {
        at: '2026-12-10T11:40:00',
        verb: 'Marked done',
        object: 'Sections 1 to 4',
        note: 'Ready for your review',
        by: 'phil',
      },
    ],
    footnote: 'From the Audit Trail. Every change keeps who, when and the value before.',
    ...overrides,
  };
}

describe('PhilActivityBlock', () => {
  beforeEach(() => dispatchNav.mockReset());

  it('renders the person, the span and every row oldest first', () => {
    render(<PhilActivityBlock block={mariaBlock()} />);
    const section = screen.getByTestId('phil-block-activity');
    expect(section).toHaveAttribute('aria-label', 'Maria Chen, Today, 9:12 to 11:40 AM');
    expect(section).toHaveTextContent('Maria Chen');
    expect(section).toHaveTextContent('Grants Manager');
    expect(section).toHaveTextContent('MC');
    const rows = screen.getAllByTestId('phil-block-activity-item');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Uploaded'),
      expect.stringContaining('Raised the request on'),
      expect.stringContaining('Marked done'),
    ]);
    expect(
      within(rows[0]).getByText(formatActivityTime('2026-12-10T09:12:00', false)),
    ).toBeInTheDocument();
    expect(section).toHaveTextContent('From the Audit Trail.');
  });

  it('shows before and after values, notes, the workspace and work Phil did for them', () => {
    render(<PhilActivityBlock block={mariaBlock()} />);
    const rows = screen.getAllByTestId('phil-block-activity-item');
    expect(rows[0]).toHaveTextContent('Finances');
    expect(rows[1]).toHaveTextContent('Request amount: $40,000 to $45,000');
    expect(rows[2]).toHaveTextContent('Ready for your review');
    expect(rows[2]).toHaveTextContent('Phil, for Maria');
  });

  it('opens a row record through the catalog-checked navigate primitive', () => {
    render(<PhilActivityBlock block={mariaBlock()} />);
    const link = screen.getByRole('button', { name: 'Open Hartwell application' });
    expect(link).toHaveAttribute('data-nav-target', `grants:${APP_ID}`);
    expect(link).toHaveAttribute('data-source-row-id', 'audit-7');
    fireEvent.click(link);
    expect(dispatchNav).toHaveBeenCalledExactlyOnceWith(
      `grants:${APP_ID}`,
      'Open Hartwell application',
    );
    // A row with no record stays plain text.
    expect(screen.getAllByTestId('phil-block-activity-record')).toHaveLength(1);
  });

  it('drops malformed rows and keeps the valid ones', () => {
    const block = {
      ...mariaBlock(),
      items: [
        { at: 'not a date', verb: 'Edited', object: 'Budget' },
        { at: '2026-12-10T09:00:00', verb: '', object: 'Budget' },
        null,
        'row',
        { at: '2026-12-10T09:30:00', verb: 'Rewrote', object: 'Section 3', changes: 'x' },
      ],
    } as unknown as PhilV3Block;
    render(<PhilActivityBlock block={block} />);
    const rows = screen.getAllByTestId('phil-block-activity-item');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Rewrote Section 3');
  });

  it.each([
    ['no person', { ...mariaBlock(), person: { name: '  ' } }],
    ['no valid row', { ...mariaBlock(), items: [{ verb: 'Edited' }] }],
    ['items not a list', { ...mariaBlock(), items: 'many' }],
    ['a different kind', { kind: 'prose', markdown: 'hi' }],
  ])('renders nothing for %s', (_label, block) => {
    const { container } = render(<PhilActivityBlock block={block as unknown as PhilV3Block} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('derives initials, dates rows across days and hides citations when asked', () => {
    const block = mariaBlock({
      person: { name: 'Dev Arjun Patel' },
      span: undefined,
      items: [
        { at: '2026-12-08T15:00:00', verb: 'Approved', object: 'Spring gala' },
        { at: '2026-12-09T09:00:00', verb: 'Edited', object: 'Fall appeal' },
      ],
      citations: [{ kind: 'program', programId: 'p1', sourceClass: 'verified_internal' }],
    });
    const { rerender } = render(<PhilActivityBlock block={block} />);
    const section = screen.getByTestId('phil-block-activity');
    expect(section).toHaveAttribute('aria-label', 'Dev Arjun Patel, recent activity');
    expect(section).toHaveTextContent('DP');
    expect(section).toHaveTextContent(formatActivityTime('2026-12-08T15:00:00', true));
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    rerender(<PhilActivityBlock block={block} showCitations={false} />);
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
  });
});

describe('activityRecordTarget', () => {
  it('deep links an application and a program, else opens the workspace', () => {
    expect(activityRecordTarget({ entityType: 'grant_application', entityId: APP_ID })).toBe(
      `grants:${APP_ID}`,
    );
    expect(activityRecordTarget({ entityType: 'grant_applications', entityId: 'short' })).toBe(
      'grants',
    );
    expect(activityRecordTarget({ entityType: 'programs', entityId: APP_ID })).toBe(
      `programs:workspace:${APP_ID}`,
    );
    expect(activityRecordTarget({ entityType: 'nonprofit_events', entityId: 'e1' })).toBe('events');
    expect(activityRecordTarget({ entityType: 'donation', entityId: 'd1' })).toBe('donors');
    expect(activityRecordTarget({ entityType: 'expense', entityId: 'x1' })).toBe('financials');
    expect(activityRecordTarget({ entityType: 'team_member', entityId: 't1' })).toBe(
      'team:directory',
    );
  });

  it('returns null for an unknown type or no record', () => {
    expect(activityRecordTarget({ entityType: 'hologram', entityId: 'h1' })).toBeNull();
    expect(activityRecordTarget(undefined)).toBeNull();
  });
});
