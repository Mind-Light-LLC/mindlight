import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PillBarAttachment } from './PillBarAttachment';

/** The picked file inside the bar: its name, type and size, and a labelled remove. */
describe('PillBarAttachment', () => {
  it('shows the name, type and size, and removes on request', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const file = new File(['x'.repeat(2048)], 'board-photo.png', { type: 'image/png' });
    render(<PillBarAttachment file={file} onRemove={onRemove} />);
    const card = screen.getByTestId('phil-island-attachment');
    expect(card).toHaveTextContent('board-photo.png');
    expect(card).toHaveTextContent('PNG, 2 KB');
    await user.click(screen.getByRole('button', { name: 'Remove board-photo.png' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
