import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PhilReplyFooter } from './PhilReplyFooter';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';

const autonomy = vi.hoisted(() => ({
  level: 'ask' as 'ask' | 'safe' | 'full',
  calls: [] as Array<{ nonprofitId: string | null | undefined; enabled: boolean | undefined }>,
}));
vi.mock('../../hooks/usePhilAutonomyLevel', () => ({
  usePhilAutonomyLevel: (nonprofitId: string | null | undefined, enabled?: boolean) => {
    autonomy.calls.push({ nonprofitId, enabled });
    return enabled ? autonomy.level : 'ask';
  },
}));
vi.mock('../../runtime/philUiActionBus', () => ({ dispatchDashboardTabNavigation: vi.fn() }));

const eventCitation = {
  citationId: 'event:ev-1',
  label: 'Event',
  sourceClass: 'verified_internal',
  raw: { kind: 'event', eventId: 'ev-1', sourceClass: 'verified_internal' },
} as unknown as PhilSourceCitation;

const reply = (extra: Partial<PhilRenderableMessage> = {}): PhilRenderableMessage => ({
  role: 'assistant',
  content: 'Saturday, Feb 20 is open.',
  ...extra,
});

const ranEventCreate = {
  v: 2,
  dryRun: false,
  mode: 'apply_plan',
  startedAt: '2026-12-10T10:00:00Z',
  finishedAt: '2026-12-10T10:00:01Z',
  steps: [{ stepIndex: 0, actionKind: 'assistant_action', target: 'event-create', status: 'ok' }],
};

beforeEach(() => {
  autonomy.level = 'ask';
  autonomy.calls = [];
});

describe('PhilReplyFooter', () => {
  it('renders nothing for a reply with no sources and nothing staged', () => {
    const { container } = render(<PhilReplyFooter msg={reply()} nonprofitId="np-1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the record pills and Suggest for a read-only answer', () => {
    render(
      <PhilReplyFooter msg={reply({ sourceCitations: [eventCitation] })} nonprofitId="np-1" />,
    );
    expect(screen.getByTestId('phil-reply-footer')).toBeInTheDocument();
    expect(screen.getByTestId('phil-inline-citations')).toBeInTheDocument();
    const chip = screen.getByTestId('phil-reply-permission');
    expect(chip).toHaveAttribute('data-permission', 'suggest');
    expect(chip).toHaveTextContent('Suggest');
    expect(chip).toHaveTextContent('What Phil may do here');
  });

  it('does not read the autonomy level unless a write ran', () => {
    render(
      <PhilReplyFooter msg={reply({ sourceCitations: [eventCitation] })} nonprofitId="np-1" />,
    );
    expect(autonomy.calls.every((call) => call.enabled === false)).toBe(true);
  });

  it('shows Approve alone when an action is staged without sources', () => {
    render(
      <PhilReplyFooter
        msg={reply({ draftAction: { kind: 'program_intake', action: 'program-create' } })}
        nonprofitId="np-1"
      />,
    );
    expect(screen.queryByTestId('phil-inline-citations')).toBeNull();
    expect(screen.getByTestId('phil-reply-permission')).toHaveAttribute(
      'data-permission',
      'approve',
    );
  });

  it('shows Auto only when the write ran and the workspace allows it', () => {
    autonomy.level = 'full';
    render(<PhilReplyFooter msg={reply({ lamExecution: ranEventCreate })} nonprofitId="np-1" />);
    expect(autonomy.calls.some((call) => call.enabled === true)).toBe(true);
    expect(screen.getByTestId('phil-reply-permission')).toHaveTextContent('Auto');
  });

  it('keeps Approve for the same write under Ask me first', () => {
    render(<PhilReplyFooter msg={reply({ lamExecution: ranEventCreate })} nonprofitId="np-1" />);
    expect(screen.getByTestId('phil-reply-permission')).toHaveTextContent('Approve');
  });

  it('shows Human-only for an act Phil never does', () => {
    render(
      <PhilReplyFooter
        msg={reply({ draftAction: { kind: 'create_contact' }, sourceCitations: [eventCitation] })}
        nonprofitId="np-1"
      />,
    );
    expect(screen.getByTestId('phil-reply-permission')).toHaveTextContent('Human-only');
  });
});
