import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilInlineBrowserSlot } from './PhilInlineBrowserSlot';
import type {
  LiveBrowserSessionView,
  PhilBrowserDeliverableAction,
} from '../philInlineBrowserTypes';

const mockUseWorkspace = vi.fn(() => ({ philInlineBrowserEnabled: true }));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => mockUseWorkspace(),
}));

const SESSION: LiveBrowserSessionView = {
  session_id: 'sess-1',
  job_id: 'job-1',
  nonprofit_id: 'mind-light-test-nonprofit',
  portal_domain: 'accounts.submittable.com',
  current_url: 'https://accounts.submittable.com/u/login',
  control_state: 'agent_driving',
  lifecycle: 'active',
  login_scope: 'org_shared',
  live_view_url: 'https://live-view.agentcore.us-west-2.amazonaws.com/sessions/sess-1',
  live_view_expires_at: '2026-12-10T20:30:00Z',
  can_take_control: true,
  can_release_control: false,
  updated_at: '2026-12-10T20:15:00Z',
};

const DELIVERABLES: PhilBrowserDeliverableAction[] = [
  { id: 'save-grant', kind: 'save_to_grants', label: 'Save to Grants' },
];

describe('PhilInlineBrowserSlot', () => {
  it('renders nothing when dark flag is disabled', () => {
    mockUseWorkspace.mockReturnValueOnce({ philInlineBrowserEnabled: false });
    const { container } = render(
      <PhilInlineBrowserSlot browserSession={SESSION} browserDeliverables={DELIVERABLES} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders inline browser card and deliverable pills when flag is enabled', () => {
    mockUseWorkspace.mockReturnValueOnce({ philInlineBrowserEnabled: true });
    render(<PhilInlineBrowserSlot browserSession={SESSION} browserDeliverables={DELIVERABLES} />);
    expect(screen.getByTestId('phil-inline-browser-card')).toBeTruthy();
    expect(screen.getByTestId('phil-browser-deliverable-pills')).toBeTruthy();
  });
});
