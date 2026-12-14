import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { UserCog } from 'lucide-react';
import { Modal } from './Modal';

// framer-motion uses IntersectionObserver / matchMedia in some animation paths
// in jsdom; provide minimal shims.
beforeEach(() => {
  document.body.style.overflow = '';
});

describe('Modal', () => {
  it('renders nothing when isOpen=false', () => {
    render(
      <Modal isOpen={false} onClose={() => {}}>
        <Modal.Header title="Hidden" />
        <Modal.Body>should not appear</Modal.Body>
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/should not appear/i)).not.toBeInTheDocument();
  });

  it('renders a dialog with title and close button when open', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose}>
        <Modal.Header title="Edit profile" icon={UserCog} onClose={onClose} />
        <Modal.Body>Body content</Modal.Body>
        <Modal.Footer>
          <button onClick={onClose}>Cancel</button>
        </Modal.Footer>
      </Modal>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Edit profile')).toBeInTheDocument();
    expect(screen.getByText('Body content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument();
  });

  it('fires onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose}>
        <Modal.Header title="X" onClose={onClose} />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on ESC by default and respects preventEscClose', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal isOpen={true} onClose={onClose}>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    rerender(
      <Modal isOpen={true} onClose={onClose} preventEscClose>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on backdrop click unless preventBackdropClose', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal isOpen={true} onClose={onClose}>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    fireEvent.click(screen.getByTestId('modal-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    rerender(
      <Modal isOpen={true} onClose={onClose} preventBackdropClose>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    fireEvent.click(screen.getByTestId('modal-backdrop'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('locks body scroll while open and restores on close', () => {
    const { rerender, unmount } = render(
      <Modal isOpen={true} onClose={() => {}}>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    expect(document.body.style.overflow).toBe('hidden');
    rerender(
      <Modal isOpen={false} onClose={() => {}}>
        <Modal.Header title="X" />
        <Modal.Body>x</Modal.Body>
      </Modal>,
    );
    expect(document.body.style.overflow).toBe('');
    unmount();
  });

  it('supports aria-labelledby for custom title labeling', () => {
    render(
      <div>
        <h1 id="external-title">External title</h1>
        <Modal isOpen={true} onClose={() => {}} aria-labelledby="external-title">
          <Modal.Body>x</Modal.Body>
        </Modal>
      </div>,
    );
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-labelledby', 'external-title');
  });

  it('focuses the initialFocusRef target when provided', async () => {
    const FocusConsumer: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
      const inputRef = React.useRef<HTMLInputElement>(null);
      return (
        <Modal isOpen={open} onClose={onClose} initialFocusRef={inputRef}>
          <Modal.Body>
            <input ref={inputRef} placeholder="first" />
          </Modal.Body>
        </Modal>
      );
    };
    await act(async () => {
      render(<FocusConsumer open={true} onClose={() => {}} />);
    });
    expect(document.activeElement).toBe(screen.getByPlaceholderText('first'));
  });
});
