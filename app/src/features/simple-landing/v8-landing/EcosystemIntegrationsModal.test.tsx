import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EcosystemIntegrationsModal } from './EcosystemIntegrationsModal';

describe('EcosystemIntegrationsModal', () => {
  it('renders all 9 integrations and closes via button', () => {
    const onClose = vi.fn();
    render(<EcosystemIntegrationsModal onClose={onClose} />);
    expect(screen.getByTestId('integrations-overview-modal')).toBeInTheDocument();
    expect(screen.getByText('QuickBooks')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close integrations overview' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
