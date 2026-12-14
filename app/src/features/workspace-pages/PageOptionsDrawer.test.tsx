import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageOptionsDrawer } from './PageOptionsDrawer';

describe('PageOptionsDrawer', () => {
  it('keeps a failed rename open and shows the write error', async () => {
    const onClose = vi.fn();
    const rename = vi.fn().mockResolvedValue({ ok: false, error: 'You no longer have access.' });
    render(
      <PageOptionsDrawer
        open
        mode="manage"
        page={{ id: 'award', title: 'Award report', pinned: false }}
        accent="#4d7254"
        actions={{
          create: vi.fn(),
          rename,
          pin: vi.fn(),
          archive: vi.fn(),
        }}
        onClose={onClose}
        onStartCreate={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Page name' }), {
      target: { value: '  Funder report  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(rename).toHaveBeenCalledWith('award', 'Funder report'));
    expect((await screen.findByRole('alert')).textContent).toContain('You no longer have access.');
    expect(onClose).not.toHaveBeenCalled();
  });
});
