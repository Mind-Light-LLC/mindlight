import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Notification from './Notification';

vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(
      (
        { children, ...props }: React.HTMLAttributes<HTMLDivElement> & Record<string, unknown>,
        ref: React.Ref<HTMLDivElement>,
      ) => {
        const { initial, animate, exit, transition, ...rest } = props;
        void initial;
        void animate;
        void exit;
        void transition;
        return (
          <div ref={ref} {...(rest as React.HTMLAttributes<HTMLDivElement>)}>
            {children}
          </div>
        );
      },
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => false,
}));

describe('Notification banner', () => {
  it('renders on the crisp white toast surface token with dark ink and semantic status role', () => {
    const onClose = vi.fn();
    render(<Notification isOpen message="Saved workspace view" type="success" onClose={onClose} />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Saved workspace view');
    expect(banner.style.background).toContain('var(--ml-color-toast-surface');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('announces error banners as interrupting alerts', () => {
    render(
      <Notification
        isOpen
        message="Can't create card: no access to Donor giving records"
        type="error"
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Can't create card: no access to Donor giving records",
    );
  });
});
