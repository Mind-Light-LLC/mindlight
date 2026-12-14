import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilConnector2faModal } from './PhilConnector2faModal';

describe('PhilConnector2faModal', () => {
  it('renders nothing when closed', () => {
    render(
      <PhilConnector2faModal
        isOpen={false}
        providerName="Submittable"
        onClose={vi.fn()}
        onSubmitCode={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('phil-connector-2fa-modal')).toBeNull();
  });

  it('requires six digits then submits the code', async () => {
    const onSubmitCode = vi.fn();
    render(
      <PhilConnector2faModal
        isOpen
        providerName="Grants.gov"
        onClose={vi.fn()}
        onSubmitCode={onSubmitCode}
      />,
    );
    const submit = screen.getByTestId('phil-connector-2fa-submit') as HTMLButtonElement;
    const input = screen.getByTestId('phil-connector-2fa-input');
    fireEvent.change(input, { target: { value: '12ab34' } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: '123456' } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmitCode).toHaveBeenCalledWith('123456'));
    expect(screen.queryByTestId('phil-connector-2fa-disclaimer')).toBeNull();
  });
});
