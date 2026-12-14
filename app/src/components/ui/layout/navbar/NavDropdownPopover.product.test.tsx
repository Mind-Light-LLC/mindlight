import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import NavDropdownPopover from './NavDropdownPopover';
import {
  NAV_TOP_PRODUCT_CHILDREN,
  NAV_TOP_RESOURCES_CHILDREN,
  NAV_TOP_TRUST_CHILDREN,
  NAV_TOP_USE_CASES_CHILDREN,
} from '@/config/navigation';

const AREAS = ['grants', 'donors', 'programs', 'finances'];

const renderPopover = (items = NAV_TOP_PRODUCT_CHILDREN, itemId = 'product') =>
  render(
    <MemoryRouter>
      <NavDropdownPopover itemId={itemId} items={items} isOpen onChildClick={vi.fn()} />
    </MemoryRouter>,
  );

describe('NavDropdownPopover Product panel', () => {
  it('lists the four workspace areas under a Workspace caption, with descriptions', () => {
    renderPopover();
    const group = screen.getByRole('group', { name: 'Workspace' });

    for (const id of AREAS) {
      const child = NAV_TOP_PRODUCT_CHILDREN.find((c) => c.id === id);
      const link = within(group).getByTestId(`nav-dropdown-child-${id}`);
      expect(link).toHaveAttribute('href', child?.to);
      expect(link).toHaveTextContent(child?.label ?? '');
      expect(link).toHaveTextContent(child?.description ?? '');
    }
  });

  it('leads with Meet Phil as the featured tile, previewed until another item is hovered', () => {
    renderPopover();
    const phil = screen.getByTestId('nav-dropdown-child-meet-phil');
    expect(phil).toHaveAttribute('href', '/meet-phil');
    expect(phil).toHaveAttribute('data-featured', 'true');
    expect(screen.getAllByRole('link')[0]).toBe(phil);
    expect(screen.getByTestId('nav-preview-meet-phil')).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByTestId('nav-dropdown-child-donors'));
    expect(screen.getByTestId('nav-preview-donors')).toBeInTheDocument();
    expect(screen.queryByTestId('nav-preview-meet-phil')).toBeNull();
  });

  it('follows keyboard focus the same way it follows hover', () => {
    renderPopover();
    fireEvent.focus(screen.getByTestId('nav-dropdown-child-finances'));

    expect(screen.getByTestId('nav-preview-finances')).toBeInTheDocument();
    expect(screen.getByTestId('nav-dropdown-child-finances')).toHaveAttribute(
      'data-active',
      'true',
    );
  });

  it('hides the preview from assistive tech, since the link text already says it', () => {
    renderPopover();
    expect(screen.getByTestId('nav-preview-meet-phil')).toHaveAttribute('aria-hidden', 'true');
  });

  it('gives Resources and Trust the same panel, each led by its featured item', () => {
    for (const [items, id, lead] of [
      [NAV_TOP_RESOURCES_CHILDREN, 'resources', 'guide'],
      [NAV_TOP_TRUST_CHILDREN, 'trust', 'why-trust-us'],
    ] as const) {
      const { unmount } = renderPopover(items, id);
      expect(screen.getByTestId(`nav-preview-${lead}`)).toBeInTheDocument();
      for (const child of items) {
        expect(child.description).toBeTruthy();
        fireEvent.mouseEnter(screen.getByTestId(`nav-dropdown-child-${child.id}`));
        expect(screen.getByTestId(`nav-preview-${child.id}`)).toBeInTheDocument();
      }
      unmount();
    }
  });

  it('keeps plain dropdowns on the simple list with no preview', () => {
    renderPopover(NAV_TOP_USE_CASES_CHILDREN, 'use-cases');
    expect(screen.queryByTestId(/^nav-preview-/)).toBeNull();
    expect(screen.getByTestId('nav-dropdown-child-for-nonprofits')).toHaveTextContent(
      /^For Nonprofits$/,
    );
  });
});
