import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilCitationDrawer, parseCitation } from './PhilCitationDrawer';

describe('PhilCitationDrawer', () => {
  it('renders nothing when closed', () => {
    render(
      <PhilCitationDrawer
        open={false}
        citation="[donor:1]"
        tableName="Donors"
        fields={[]}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('phil-citation-drawer')).toBeNull();
  });

  it('shows fields, sync time, link and closes', () => {
    const onClose = vi.fn();
    render(
      <PhilCitationDrawer
        open
        citation="[donor:42]"
        tableName="Donors"
        syncedAtIso="2026-01-01T00:00:00Z"
        fields={[{ label: 'Name', value: 'Ada' }]}
        recordHref="/donors/42"
        onClose={onClose}
      />,
    );
    expect(screen.getByText('Ada')).toBeTruthy();
    expect(screen.getByText('Record 42')).toBeTruthy();
    expect(screen.getByTestId('phil-citation-synced').textContent).toContain('Last synced');
    expect(screen.getByText('Open in workspace').getAttribute('href')).toBe('/donors/42');
    fireEvent.click(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('handles missing sync time and parses tokens', () => {
    render(
      <PhilCitationDrawer open citation="grant" tableName="Grants" fields={[]} onClose={vi.fn()} />,
    );
    expect(screen.getByText('Sync time unavailable')).toBeTruthy();
    expect(parseCitation('[a:b:c]')).toEqual({ kind: 'a', id: 'b:c' });
  });
});
