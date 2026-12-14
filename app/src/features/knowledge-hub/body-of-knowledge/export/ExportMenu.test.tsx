import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { ExportMenu } from './ExportMenu';

function renderMenu(disabled = false) {
  const handlers = {
    onExportMarkdown: vi.fn(),
    onExportPdf: vi.fn(),
    onExportJsonLd: vi.fn(),
  };
  render(<ExportMenu disabled={disabled} {...handlers} />);
  return handlers;
}

describe('ExportMenu', () => {
  it('opens the menu with three entries', () => {
    renderMenu();
    fireEvent.click(screen.getByRole('button', { name: /Export/ }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
    expect(screen.getByRole('menuitem', { name: 'Markdown (.md)' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'PDF (.pdf)' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Data bundle (JSON-LD)' })).toBeInTheDocument();
  });

  it('fires the matching handler for each entry and closes', () => {
    const handlers = renderMenu();
    for (const [name, handler] of [
      ['Markdown (.md)', handlers.onExportMarkdown],
      ['PDF (.pdf)', handlers.onExportPdf],
      ['Data bundle (JSON-LD)', handlers.onExportJsonLd],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: /Export/ }));
      fireEvent.click(screen.getByRole('menuitem', { name }));
      expect(handler).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).toBeNull();
    }
  });

  it('stays closed while disabled', () => {
    renderMenu(true);
    const trigger = screen.getByRole('button', { name: /Export/ });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
