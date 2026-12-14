import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhilInlineBrowserCard } from './PhilInlineBrowserCard';
import { PhilDeliverableActionPills } from './PhilDeliverableActionPills';
import type {
  BrowserSessionActionRequest,
  BrowserSessionActionResponse,
  LiveBrowserSessionView,
  PhilBrowserDeliverableAction,
} from './philInlineBrowserTypes';

const FORBIDDEN_JARGON = [
  /paused at sign-in/i,
  /blindfolded takeover/i,
  /auto-hibernate/i,
  /us-west-2 vpc/i,
  /allowlist verified/i,
  /agent_driving/i,
  /human_control/i,
  /handing_back/i,
];

function makeSession(overrides: Partial<LiveBrowserSessionView> = {}): LiveBrowserSessionView {
  return {
    session_id: 'sess-1',
    job_id: 'job-1',
    nonprofit_id: 'mind-light-test-nonprofit',
    portal_domain: 'accounts.submittable.com',
    current_url: 'https://accounts.submittable.com/u/login',
    control_state: 'agent_driving',
    lifecycle: 'active',
    login_scope: 'org_shared',
    live_view_url: 'https://live.example.com/stream/sess-1',
    live_view_expires_at: '2026-12-10T22:00:00Z',
    can_take_control: true,
    can_release_control: false,
    updated_at: '2026-12-10T21:05:00Z',
    ...overrides,
  };
}

function assertNoInternalJargon(container: HTMLElement) {
  const text = container.textContent ?? '';
  for (const pattern of FORBIDDEN_JARGON) {
    expect(text).not.toMatch(pattern);
  }
}

afterEach(() => {
  cleanup();
});

describe('PhilInlineBrowserCard', () => {
  it('renders a minimal inline browser frame with domain/URL, expand toggle, and Take control button', () => {
    const { container } = render(<PhilInlineBrowserCard session={makeSession()} />);

    expect(screen.getByTestId('phil-inline-browser-url')).toHaveTextContent(
      'accounts.submittable.com/u/login',
    );
    expect(screen.getByTestId('phil-inline-browser-control-btn')).toHaveTextContent('Take control');
    expect(screen.getByTestId('phil-inline-browser-iframe')).toHaveAttribute(
      'src',
      'https://live.example.com/stream/sess-1',
    );
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    assertNoInternalJargon(container);
  });

  it('toggles inline viewport height when expand icon is clicked', () => {
    render(<PhilInlineBrowserCard session={makeSession()} />);
    const viewport = screen.getByTestId('phil-inline-browser-viewport');
    const expandBtn = screen.getByTestId('phil-inline-browser-expand');

    expect(viewport.style.height).toBe('320px');
    fireEvent.click(expandBtn);
    expect(viewport.style.height).toBe('540px');
    expect(expandBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(expandBtn);
    expect(viewport.style.height).toBe('320px');
  });

  it('transitions from Take control to Done and back through the backend session contract', async () => {
    const handler = vi.fn(
      async (req: BrowserSessionActionRequest): Promise<BrowserSessionActionResponse> => {
        if (req.action === 'take_control') {
          return {
            ok: true,
            session: makeSession({
              control_state: 'human_control',
              can_take_control: false,
              can_release_control: true,
            }),
          };
        }
        return {
          ok: true,
          session: makeSession({
            control_state: 'agent_driving',
            can_take_control: true,
            can_release_control: false,
            current_url: 'https://accounts.submittable.com/submissions',
          }),
          reread_url: 'https://accounts.submittable.com/submissions',
        };
      },
    );

    const { container } = render(
      <PhilInlineBrowserCard session={makeSession()} onSessionAction={handler} />,
    );

    fireEvent.click(screen.getByTestId('phil-inline-browser-control-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('phil-inline-browser-control-btn')).toHaveTextContent('Done');
    });
    expect(handler).toHaveBeenCalledWith({
      action: 'take_control',
      nonprofit_id: 'mind-light-test-nonprofit',
      session_id: 'sess-1',
    });
    assertNoInternalJargon(container);

    fireEvent.click(screen.getByTestId('phil-inline-browser-control-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('phil-inline-browser-control-btn')).toHaveTextContent(
        'Take control',
      );
    });
    expect(handler).toHaveBeenLastCalledWith({
      action: 'done',
      nonprofit_id: 'mind-light-test-nonprofit',
      session_id: 'sess-1',
    });
    expect(screen.getByTestId('phil-inline-browser-url')).toHaveTextContent(
      'accounts.submittable.com/submissions',
    );
    assertNoInternalJargon(container);
  });

  it('renders plain-language errors with zero internal jargon when takeover is rejected', async () => {
    const handler = vi.fn(async (): Promise<BrowserSessionActionResponse> => ({
      ok: false,
      error: 'personal_session_owner_only',
    }));

    const { container } = render(
      <PhilInlineBrowserCard session={makeSession()} onSessionAction={handler} />,
    );

    fireEvent.click(screen.getByTestId('phil-inline-browser-control-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('phil-inline-browser-error')).toHaveTextContent(
        'Only the person who started this sign-in can take control.',
      );
    });
    assertNoInternalJargon(container);
  });

  it('shows clean loading, iframe error, and ended fallbacks', () => {
    const { rerender, container } = render(
      <PhilInlineBrowserCard session={makeSession({ live_view_url: null })} />,
    );
    expect(screen.getByTestId('phil-inline-browser-loading')).toHaveTextContent('Opening page...');
    assertNoInternalJargon(container);

    rerender(<PhilInlineBrowserCard session={makeSession()} />);
    fireEvent.error(screen.getByTestId('phil-inline-browser-iframe'));
    expect(screen.getByTestId('phil-inline-browser-frame-error')).toHaveTextContent(
      'Could not load the live view.',
    );
    assertNoInternalJargon(container);

    rerender(<PhilInlineBrowserCard session={makeSession({ lifecycle: 'hibernated' })} />);
    expect(screen.getByTestId('phil-inline-browser-ended')).toHaveTextContent(
      'Browser session ended.',
    );
    expect(screen.queryByTestId('phil-inline-browser-control-btn')).toBeNull();
    assertNoInternalJargon(container);
  });
});

describe('PhilDeliverableActionPills', () => {
  it('renders 1-click deliverable pills and marks completed after trigger', async () => {
    const actions: PhilBrowserDeliverableAction[] = [
      {
        id: 'save-grants',
        label: 'Save to Grants',
        kind: 'save_to_grants',
        completedLabel: 'Saved to Grants',
      },
      {
        id: 'open-loi',
        label: 'Open LOI draft',
        kind: 'open_loi_draft',
        completedLabel: 'Opened LOI draft',
      },
    ];
    const onTrigger = vi.fn(async () => {});

    render(<PhilDeliverableActionPills actions={actions} onTrigger={onTrigger} />);

    const saveBtn = screen.getByTestId('phil-deliverable-pill-save-grants');
    const loiBtn = screen.getByTestId('phil-deliverable-pill-open-loi');
    expect(saveBtn).toHaveTextContent('Save to Grants');
    expect(loiBtn).toHaveTextContent('Open LOI draft');

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveBtn).toHaveTextContent('Saved to Grants');
    });
    expect(onTrigger).toHaveBeenCalledWith(actions[0]);
  });
});
