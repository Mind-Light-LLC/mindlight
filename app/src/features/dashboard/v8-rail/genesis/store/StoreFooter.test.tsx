import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StoreFooter } from './StoreFooter';

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

describe('StoreFooter', () => {
  it('disables buttons when nothing is selected and links disabledReason via aria-describedby', () => {
    const onPreview = vi.fn();
    const onUse = vi.fn();
    const { rerender } = render(
      <StoreFooter
        sentence="Pick a workspace to see what you get."
        hasSelection={false}
        canUse={false}
        disabledReason={null}
        onPreviewCards={onPreview}
        onUse={onUse}
      />,
    );

    expect(screen.getByRole('button', { name: 'Preview cards' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use this workspace' })).toBeDisabled();

    rerender(
      <StoreFooter
        sentence="Phil will map it."
        hasSelection
        canUse={false}
        disabledReason="Needs custom lists."
        accentColorId="team"
        onPreviewCards={onPreview}
        onUse={onUse}
      />,
    );

    const useBtn = screen.getByRole('button', { name: 'Use this workspace' });
    expect(useBtn).toBeDisabled();
    const describedBy = useBtn.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent('Needs custom lists.');

    fireEvent.click(screen.getByRole('button', { name: 'Preview cards' }));
    expect(onPreview).toHaveBeenCalledTimes(1);
  });
});
