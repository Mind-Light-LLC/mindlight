import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PrivacySection } from './PrivacySection';

describe('PrivacySection', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens each policy on a page that still exists, in a new tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<PrivacySection onShowAuditLogs={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Privacy policy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Data retention' }));

    expect(open.mock.calls).toEqual([
      ['/privacy-policy', '_blank', 'noopener,noreferrer'],
      ['/privacy', '_blank', 'noopener,noreferrer'],
    ]);
  });

  it('no longer links the parked trust and security pages', () => {
    render(<PrivacySection onShowAuditLogs={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Security practices' })).toBeNull();
  });

  it('opens the audit log through its handler and hides the button for non-admins', () => {
    const onShowAuditLogs = vi.fn();
    const { rerender } = render(<PrivacySection onShowAuditLogs={onShowAuditLogs} />);
    fireEvent.click(screen.getByRole('button', { name: 'Security audit logs' }));
    expect(onShowAuditLogs).toHaveBeenCalledTimes(1);

    rerender(<PrivacySection canViewAuditLogs={false} onShowAuditLogs={onShowAuditLogs} />);
    expect(screen.queryByRole('button', { name: 'Security audit logs' })).toBeNull();
  });
});
