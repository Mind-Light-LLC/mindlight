import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IntegrationsContextSection } from './IntegrationsContextSection';

describe('IntegrationsContextSection', () => {
  it('centers the header, omits retired caption blocks, and updates right column on icon click', () => {
    const { container } = render(<IntegrationsContextSection />);
    expect(container.querySelector('#sec-integrations')).toHaveAttribute('tabindex', '-1');

    const heading = screen.getByRole('heading', {
      level: 2,
      name: /Your apps, files, memory, and staff flow into one record\./i,
    });
    expect(heading.parentElement).toHaveStyle({ textAlign: 'center' });
    expect(
      screen.queryByText(/Original rows kept alongside normalized workspace records/i),
    ).toBeNull();
    expect(screen.queryByText(/How it lives in your record/i)).toBeNull();

    const driveBtn = screen.getByRole('button', { name: 'Google Drive' });
    expect(driveBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.textContent).not.toMatch(/Document Upload|uploaded Drive documents/i);

    const keelaBtn = screen.getByRole('button', { name: 'Keela' });
    fireEvent.click(keelaBtn);
    expect(keelaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(driveBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('heading', { level: 3, name: 'Keela' })).toBeInTheDocument();

    const memoryBtn = screen.getByRole('button', { name: 'Memory' });
    fireEvent.click(memoryBtn);
    expect(memoryBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/How Phil cites .* in an answer/i)).toHaveTextContent(/Memory/i);
  });
});
