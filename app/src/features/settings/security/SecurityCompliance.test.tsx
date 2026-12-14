import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const signOutMock = vi.fn(async () => ({ error: null as null | { message: string } }));
const setDashboardTab = vi.fn();
const toastSuccess = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      auth: {
        signOut: (...args: unknown[]) => signOutMock(...args),
      },
    },
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: toastSuccess, error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ setDashboardTab }),
}));

vi.mock('./EnterpriseIdentitySettings', () => ({
  EnterpriseIdentitySettings: () => <div data-testid="enterprise-identity" />,
}));

vi.mock('./MfaSection', () => ({
  MfaSection: ({ highlight }: { highlight?: boolean }) => (
    <div data-testid="mfa-section" data-highlight={String(Boolean(highlight))} />
  ),
}));

vi.mock('./ComplianceDocsSection', () => ({
  ComplianceDocsSection: () => <div data-testid="compliance-docs" />,
}));

vi.mock('./ConfidentialModePanel', () => ({
  ConfidentialModePanel: ({
    nonprofitId,
    canManage,
    isPlatformAdmin,
  }: {
    nonprofitId?: string;
    canManage?: boolean;
    isPlatformAdmin?: boolean;
  }) => (
    <div
      data-testid="confidential-mode-panel"
      data-nonprofit-id={nonprofitId ?? ''}
      data-can-manage={String(Boolean(canManage))}
      data-platform-admin={String(Boolean(isPlatformAdmin))}
    />
  ),
}));

vi.mock('./PrivacySection', () => ({
  PrivacySection: ({ onShowAuditLogs }: { onShowAuditLogs: () => void }) => (
    <button type="button" onClick={onShowAuditLogs}>
      Open audit logs
    </button>
  ),
}));

vi.mock('../AuditLogViewer', () => ({
  default: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="audit-log-viewer">
      <button type="button" onClick={onBack}>
        Back from audit logs
      </button>
    </div>
  ),
}));

vi.mock('../account', () => ({
  DeleteAccountSection: () => <div data-testid="delete-account-section" />,
}));

import SecurityCompliance from './SecurityCompliance';

describe('SecurityCompliance', () => {
  afterEach(() => {
    cleanup();
    signOutMock.mockReset();
    signOutMock.mockResolvedValue({ error: null });
    setDashboardTab.mockReset();
    toastSuccess.mockReset();
  });

  it('renders 2FA, active sessions, and privacy controls without broken enterprise cards', async () => {
    render(
      <SecurityCompliance
        nonprofit={{ id: 'org-1', name: 'Harbor Light Community Fund' }}
        prefillControlId="mfa-enroll"
      />,
    );

    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument();
    expect(screen.getByTestId('mfa-section')).toHaveAttribute('data-highlight', 'true');
    expect(screen.getByTestId('confidential-mode-panel')).toHaveAttribute(
      'data-nonprofit-id',
      'org-1',
    );
    expect(screen.getByTestId('confidential-mode-panel')).toHaveAttribute(
      'data-can-manage',
      'true',
    );
    expect(screen.getByText('Other devices')).toBeInTheDocument();
    expect(screen.getByTestId('delete-account-section')).toBeInTheDocument();
    expect(screen.queryByTestId('enterprise-identity')).toBeNull();
    expect(screen.queryByTestId('compliance-docs')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sign others out' }));
    await waitFor(() => expect(signOutMock).toHaveBeenCalledWith({ scope: 'others' }));
    expect(toastSuccess).toHaveBeenCalledWith('Other sessions signed out.');
  });

  it('displays an alert when signing out other sessions fails and toggles audit log viewer', async () => {
    signOutMock.mockResolvedValueOnce({ error: { message: 'network error' } });
    render(<SecurityCompliance nonprofit={{ id: 'org-1' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign others out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not sign out other sessions right now.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open audit logs' }));
    expect(screen.getByTestId('audit-log-viewer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back from audit logs' }));
    expect(screen.getByRole('heading', { name: 'Security' })).toBeInTheDocument();
  });
});
