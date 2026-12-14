import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '@components/ui/Toast';
import { AlertDialogProvider } from '@components/ui/AlertDialog';
import ConnectorFlowPreviewPage from './ConnectorFlowPreviewPage';

describe('ConnectorFlowPreviewPage', () => {
  it('renders the real Mind Light connector flow preview across Phil stream, Connect Your Tools, and Vault', () => {
    render(
      <ToastProvider>
        <AlertDialogProvider>
          <ConnectorFlowPreviewPage />
        </AlertDialogProvider>
      </ToastProvider>,
    );

    expect(screen.getByTestId('connector-flow-preview')).toBeInTheDocument();
    expect(screen.getByText('Connected data & Phil')).toBeInTheDocument();
    expect(screen.queryByTestId('door-tab-settings')).toBeNull();
    expect(screen.getByTestId('phil-connector-card-quickbooks')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-plaid')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-bloomerang')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-keela')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-signupgenius')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('preview-trigger-sweep'));
    expect(screen.getByText(/15-minute background sweep notice/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('preview-ask-phil'));
    expect(screen.getAllByText('$148,400').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByTestId('door-tab-vault'));
    expect(screen.getByTestId('connector-vault-panel')).toBeInTheDocument();
  });
});
