import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EcosystemPillarModal } from './EcosystemPillarModal';

describe('EcosystemPillarModal', () => {
  it('lets visitors explore interactive role connections and closes cleanly', () => {
    const onClose = vi.fn();
    render(<EcosystemPillarModal kind="roles" onClose={onClose} />);

    expect(screen.getByTestId('pillar-modal-roles')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Foundations' }));
    expect(screen.getByText(/Live grantee milestone pace/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close detail modal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
