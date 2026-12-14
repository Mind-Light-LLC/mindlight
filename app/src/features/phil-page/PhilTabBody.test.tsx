import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ workspace: {} as Record<string, unknown> }));

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => mocks.workspace }));
vi.mock('@features/phil', () => ({ PhilView: () => <div data-testid="phil-conversation" /> }));
vi.mock('./PhilPage', () => ({ PhilPage: () => <div data-testid="phil-page" /> }));

import { PhilTabBody } from './PhilTabBody';

beforeEach(() => {
  mocks.workspace = {};
});

describe('PhilTabBody', () => {
  it('renders the full-page conversation while phil.manage_page is dark', () => {
    render(<PhilTabBody routeTabId="phil" />);
    expect(screen.getByTestId('phil-conversation')).toBeTruthy();
    expect(screen.queryByTestId('phil-page')).toBeNull();
  });

  it('keeps phil:overview on the conversation while phil.manage_page is dark', () => {
    render(<PhilTabBody routeTabId="phil:overview" />);
    expect(screen.getByTestId('phil-conversation')).toBeTruthy();
    expect(screen.queryByTestId('phil-page')).toBeNull();
  });

  it('opens the Phil page on phil:overview, bare phil, and omitted routes when phil.manage_page is on', async () => {
    mocks.workspace = { philManagePage: true };
    const { rerender } = render(<PhilTabBody routeTabId="phil:overview" />);
    expect(await screen.findByTestId('phil-page')).toBeTruthy();
    expect(screen.queryByTestId('phil-conversation')).toBeNull();

    rerender(<PhilTabBody routeTabId="phil" />);
    expect(await screen.findByTestId('phil-page')).toBeTruthy();
    expect(screen.queryByTestId('phil-conversation')).toBeNull();

    rerender(<PhilTabBody />);
    expect(await screen.findByTestId('phil-page')).toBeTruthy();
    expect(screen.queryByTestId('phil-conversation')).toBeNull();
  });
});
