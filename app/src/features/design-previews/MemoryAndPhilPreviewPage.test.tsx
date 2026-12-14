import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import MemoryAndPhilPreviewPage from './MemoryAndPhilPreviewPage';

function setUrl(query: string) {
  window.history.replaceState(null, '', `/__previews/memory-and-phil${query}`);
}

describe('MemoryAndPhilPreviewPage', () => {
  afterEach(() => {
    resetOverlayRuntime();
  });

  it('renders Memory with a visible Memory heading, Upload button, and interactive Action Cards', async () => {
    setUrl('?tab=memory&scene=morning');
    render(<MemoryAndPhilPreviewPage />);

    expect(await screen.findByRole('heading', { name: 'Memory' })).toBeInTheDocument();
    expect(screen.getByTestId('memory-card-page')).toHaveAttribute('data-titled-gold-page', 'true');
    const uploadBtn = screen.getByTestId('memory-upload-btn');
    expect(uploadBtn).toHaveTextContent('Upload');

    fireEvent.click(uploadBtn);
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(layer.getAllByText('HUD-Continuum-NOFO-FY27-318p.pdf').length).toBeGreaterThan(0);
    expect(layer.getAllByText('Spring-Mobile-Pantry-Photos (24 photos)').length).toBeGreaterThan(0);
  });

  it('confirms candidate facts in Phil wants to save and updates Who we are', async () => {
    setUrl('?tab=memory&card=confirm&scene=morning');
    render(<MemoryAndPhilPreviewPage />);

    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(layer.getByText(/Founded year confirmed as 2014/)).toBeInTheDocument();
    const confirmButtons = layer.getAllByRole('button', { name: 'Confirm' });
    fireEvent.click(confirmButtons[0]!);
    expect(layer.queryByText(/Founded year confirmed as 2014/)).toBeNull();
  });

  it('renders Phil tab for admin with Connections, Guardrails, full org Activity, and Your chats with ongoing indicators', async () => {
    setUrl('?tab=phil&role=admin&scene=morning');
    render(<MemoryAndPhilPreviewPage />);

    expect(await screen.findByRole('heading', { name: 'Phil' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Connections' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Guardrails' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your chats' })).toBeInTheDocument();
    expect(screen.getByText('Operating · Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText(/Rosa Tran staged Alameda County Q4 report draft/)).toBeInTheDocument();
  });

  it('scopes Phil tab Activity for non-admin members to their own activity plus shared admin updates only', async () => {
    setUrl('?tab=phil&role=member&scene=morning');
    render(<MemoryAndPhilPreviewPage />);

    expect(await screen.findByRole('heading', { name: 'Your activity' })).toBeInTheDocument();
    expect(
      screen.getByText(/Admin update: Maya Lin enabled Claude MCP read \+ stage access/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Rosa Tran staged Alameda County Q4 report draft/)).toBeNull();
  });
});
