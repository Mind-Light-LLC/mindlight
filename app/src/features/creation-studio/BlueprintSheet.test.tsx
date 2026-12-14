import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { BlueprintSheet } from './BlueprintSheet';

function setViewport(narrow: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: narrow,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

function renderSheet(overrides: Partial<React.ComponentProps<typeof BlueprintSheet>> = {}) {
  const props: React.ComponentProps<typeof BlueprintSheet> = {
    open: true,
    onClose: vi.fn(),
    title: 'New program',
    accent: '#059669',
    ariaLabel: 'Create a program',
    whyNow: <div data-testid="why-now-node">why now</div>,
    composer: <input aria-label="Program name" />,
    preview: <div data-testid="preview-node">preview card</div>,
    primaryLabel: 'Create program',
    onPrimary: vi.fn(),
    ...overrides,
  };
  render(<BlueprintSheet {...props} />);
  return props;
}

afterEach(() => {
  setViewport(false);
});

describe('BlueprintSheet', () => {
  it('renders the header, why-now, composer, and in-sheet preview pane', () => {
    setViewport(false);
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Create a program' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'New program' })).toBeInTheDocument();
    expect(screen.getByTestId('why-now-node')).toBeInTheDocument();
    expect(screen.getByTestId('blueprint-composer')).toBeInTheDocument();
    const previewPane = screen.getByTestId('blueprint-preview-pane');
    expect(previewPane).toBeInTheDocument();
    expect(previewPane).toContainElement(screen.getByTestId('preview-node'));
    expect(screen.getByText('Preview')).toBeInTheDocument();
  });

  it('fires the primary action and disables it while busy', () => {
    setViewport(false);
    const onPrimary = vi.fn();
    const { rerender } = render(
      <BlueprintSheet
        open
        onClose={vi.fn()}
        title="New program"
        accent="#059669"
        ariaLabel="Create a program"
        composer={<div />}
        preview={<div />}
        primaryLabel="Create program"
        onPrimary={onPrimary}
      />,
    );
    const button = screen.getByTestId('blueprint-primary');
    fireEvent.click(button);
    expect(onPrimary).toHaveBeenCalledTimes(1);
    rerender(
      <BlueprintSheet
        open
        onClose={vi.fn()}
        title="New program"
        accent="#059669"
        ariaLabel="Create a program"
        composer={<div />}
        preview={<div />}
        primaryLabel="Create program"
        onPrimary={onPrimary}
        busy
      />,
    );
    expect(screen.getByTestId('blueprint-primary')).toBeDisabled();
  });

  it('renders the error in a role="alert" region', () => {
    setViewport(false);
    renderSheet({ error: 'Could not save. Your changes are kept.' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not save. Your changes are kept.');
  });

  it('closes on Escape via GlassSheet', () => {
    setViewport(false);
    const onClose = vi.fn();
    renderSheet({ onClose });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches to a bottom sheet with the preview below the composer under 640px', () => {
    setViewport(true);
    renderSheet();
    expect(screen.getByRole('dialog')).toHaveAttribute('data-glass-sheet-side', 'bottom');
    // The preview pane is ordered after the composer when stacked.
    expect(screen.getByTestId('blueprint-preview-pane').style.order).toBe('2');
  });
});

describe('the progress rail', () => {
  it('draws nothing when the record has nothing to measure', () => {
    renderSheet();
    expect(screen.queryByTestId('blueprint-progress')).toBeNull();
  });

  it('reports the fraction, and takes the workspace accent rather than gold', () => {
    renderSheet({ completion: 0.5, accent: '#059669' });
    const rail = screen.getByTestId('blueprint-progress');
    expect(rail.getAttribute('aria-valuenow')).toBe('50');
    expect((rail.firstElementChild as HTMLElement).style.background).toContain('rgb(5, 150, 105)');
  });

  it('clamps a caller that hands it nonsense', () => {
    renderSheet({ completion: 4 });
    expect(screen.getByTestId('blueprint-progress').getAttribute('aria-valuenow')).toBe('100');
  });
});

describe('the sheet chrome', () => {
  it('shows the percentage beside the rail', () => {
    renderSheet({ completion: 0.4 });
    expect(screen.getByTestId('blueprint-progress-percent').textContent).toBe('40%');
  });

  it('keeps the rail at the top, above the composer', () => {
    renderSheet({ completion: 0.4 });
    const rail = screen.getByTestId('blueprint-progress');
    const composer = screen.getByTestId('blueprint-composer');
    // Node.DOCUMENT_POSITION_FOLLOWING: the composer comes after the rail.
    expect(rail.compareDocumentPosition(composer) & 4).toBeTruthy();
  });

  it('gives the primary action the workspace accent, not brand gold', () => {
    renderSheet({ accent: '#059669' });
    const button = screen.getByTestId('blueprint-primary');
    expect(button.className).not.toMatch(/gold/i);
    expect(button.getAttribute('style') ?? '').toContain('#059669');
  });
});
