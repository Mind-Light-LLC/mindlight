import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlertDialogProvider } from '@components/ui/AlertDialog';
import { PhilStateProvider } from '@features/phil';
import { PhilStreamConnectorPreviewBody } from './PhilStreamConnectorPreviewBody';

describe('PhilStreamConnectorPreviewBody', () => {
  it('renders all 5 connector auth shapes and appends sweep + cited Phil answers', () => {
    render(
      <AlertDialogProvider>
        <PhilStateProvider>
          <PhilStreamConnectorPreviewBody />
        </PhilStateProvider>
      </AlertDialogProvider>,
    );

    expect(screen.getByTestId('phil-connector-card-quickbooks')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-plaid')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-bloomerang')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-keela')).toBeInTheDocument();
    expect(screen.getByTestId('phil-connector-card-signupgenius')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('preview-trigger-sweep'));
    expect(screen.getByText(/15-minute background sweep notice/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('preview-ask-phil'));
    expect(screen.getAllByText('$148,400').length).toBeGreaterThanOrEqual(2);
  });
});
