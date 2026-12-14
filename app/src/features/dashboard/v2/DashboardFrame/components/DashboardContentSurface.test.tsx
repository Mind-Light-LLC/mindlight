import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import DashboardContentSurface, { DASHBOARD_PAGE_INSET } from './DashboardContentSurface';

/**
 * A scoped program workspace paints edge to edge and scrolls on this shell.
 * It used to be overflow hidden on the claim that the page owned a scroller.
 * The page does not, so a hidden shell clipped it.
 */

const inner = (container: HTMLElement) =>
  container.firstElementChild?.firstElementChild as HTMLElement;

describe('DashboardContentSurface', () => {
  it('gives a scoped program workspace no inset and scrolls it on the shell', () => {
    const { container } = render(
      <DashboardContentSurface activeTab="programs:workspace:abc-123">
        <div>body</div>
      </DashboardContentSurface>,
    );
    expect(inner(container).style.padding).toBe('0px');
    expect(inner(container).style.overflowY).toBe('auto');
  });

  it('scrolls the Team card page on the shell without a page inset', () => {
    const { container } = render(
      <DashboardContentSurface activeTab="team">
        <div>body</div>
      </DashboardContentSurface>,
    );
    expect(inner(container).style.padding).toBe('0px');
    expect(inner(container).style.overflowY).toBe('auto');
  });

  it('keeps the inset for the org-level Programs list', () => {
    const { container } = render(
      <DashboardContentSurface activeTab="programs">
        <div>body</div>
      </DashboardContentSurface>,
    );
    // Matched on the full id, not the root, so the two do not move together.
    expect(inner(container).style.padding).not.toBe('0px');
    expect(inner(container).style.overflowY).toBe('auto');
  });

  it('still insets an ordinary workspace', () => {
    const { container } = render(
      <DashboardContentSurface activeTab="donors">
        <div>body</div>
      </DashboardContentSurface>,
    );
    expect(inner(container).style.overflowY).toBe('auto');
    expect(DASHBOARD_PAGE_INSET).toContain('3.6rem');
  });

  it('still treats a listed full-bleed tab as full bleed', () => {
    const { container } = render(
      <DashboardContentSurface activeTab="grants:applications">
        <div>body</div>
      </DashboardContentSurface>,
    );
    expect(inner(container).style.padding).toBe('0px');
  });
});
