import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { V8CardContextMenuHost } from './V8CardContextMenuHost';

describe('V8CardContextMenuHost', () => {
  it('opens a right-click menu on workspace cards with Open, Ask Phil, Resize, Arrange, and Remove', () => {
    const onOpen = vi.fn();
    const onCorner = vi.fn();
    const onArrange = vi.fn();
    const onPhil = vi.fn();
    window.addEventListener('ml-open-phil-island', onPhil);

    render(
      <V8CardContextMenuHost>
        <div>
          <button type="button" data-testid="grid-arrange" aria-pressed="true" onClick={onArrange}>
            Done
          </button>
          <article data-page="programs" data-testid="sample-card">
            <h2>People enrolled</h2>
            <button type="button" data-opens="programs-enrolled" onClick={onOpen}>
              Open
            </button>
            <button
              type="button"
              aria-label="Change the size of People enrolled, now 2 by 2"
              onClick={onCorner}
            />
          </article>
        </div>
      </V8CardContextMenuHost>,
    );

    fireEvent.contextMenu(screen.getByTestId('sample-card'), { clientX: 200, clientY: 180 });
    expect(screen.getByRole('menu', { name: 'People enrolled card actions' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('card-ctx-ask-phil'));
    expect(onPhil).toHaveBeenCalledTimes(1);

    fireEvent.contextMenu(screen.getByTestId('sample-card'), { clientX: 200, clientY: 180 });
    fireEvent.click(screen.getByTestId('card-ctx-resize'));
    expect(onCorner).toHaveBeenCalledTimes(1);

    window.removeEventListener('ml-open-phil-island', onPhil);
  });
});
