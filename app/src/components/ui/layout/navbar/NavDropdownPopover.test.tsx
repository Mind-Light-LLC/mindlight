import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import NavDropdownPopover from './NavDropdownPopover';
import { NAV_TOP_PRODUCT_CHILDREN } from '@/config/navigation';

const renderPopover = () =>
  render(
    <MemoryRouter>
      <NavDropdownPopover
        itemId="product"
        items={NAV_TOP_PRODUCT_CHILDREN}
        isOpen
        onChildClick={vi.fn()}
      />
    </MemoryRouter>,
  );

describe('NavDropdownPopover new-tab children', () => {
  it('opens the Giving Map in a new tab', () => {
    renderPopover();
    const givingMap = screen.getByTestId('nav-dropdown-child-giving-map');

    expect(givingMap).toHaveAttribute('href', '/map');
    expect(givingMap).toHaveAttribute('target', '_blank');
    expect(givingMap.getAttribute('rel')).toContain('noopener');
  });

  it('tells assistive tech the Giving Map leaves for a new tab', () => {
    renderPopover();
    expect(
      screen.getByRole('link', { name: /giving map \(opens in a new tab\)/i }),
    ).toBeInTheDocument();
  });

  it('leaves every other child navigating in place', () => {
    renderPopover();
    for (const child of NAV_TOP_PRODUCT_CHILDREN.filter((c) => !c.newTab)) {
      const el = screen.getByTestId(`nav-dropdown-child-${child.id}`);
      expect(el).toHaveAttribute('href', child.to);
      expect(el).not.toHaveAttribute('target');
      expect(el).not.toHaveAttribute('rel');
    }
  });

  it('marks exactly one Product child as new-tab, so the flag stays deliberate', () => {
    expect(NAV_TOP_PRODUCT_CHILDREN.filter((c) => c.newTab).map((c) => c.id)).toEqual([
      'giving-map',
    ]);
  });
});
