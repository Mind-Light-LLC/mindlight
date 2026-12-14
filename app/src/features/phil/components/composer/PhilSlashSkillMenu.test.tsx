/**
 * Rendered behaviour of the grouped skills catalog.
 *
 * These assert the two things a screenshot would show and one it would not:
 * the groups render in workspace order with headers, and each group's colour is
 * literally `accentForTab(workspace)` rather than a value that merely looks
 * close. The last point is why this is a test and not a screenshot: a second
 * hard-coded palette drifting out of step with the dashboard chrome is exactly
 * the failure that would still look correct in a picture.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilSlashSkillMenu } from './PhilSlashSkillMenu';
import { groupSlashSkills, type PhilSlashSkill } from './philSlashSkillGroups';
import { accentForTab } from '../../shell/navigation';

/**
 * `accentForTab` returns a hex and JSDOM serializes every colour as `rgb()`, so
 * comparisons go through this rather than through string equality on the hex.
 */
function asRgb(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function skill(id: string, workspace: PhilSlashSkill['workspace']): PhilSlashSkill {
  return { id, label: `${id} label`, goal: `${id} goal`, workspace };
}

const SKILLS = [
  skill('finance-health', 'financials'),
  skill('grant-draft', 'grants'),
  skill('donor-brief', 'donors'),
  skill('loi', 'grants'),
];

function renderMenu(selectedIdx = 0, onSelect = vi.fn(), onHover = vi.fn()) {
  render(
    <PhilSlashSkillMenu
      groups={groupSlashSkills(SKILLS)}
      selectedIdx={selectedIdx}
      onHover={onHover}
      onSelect={onSelect}
    />,
  );
  return { onSelect, onHover };
}

describe('PhilSlashSkillMenu', () => {
  it('renders one header per workspace, in workspace order', () => {
    renderMenu();
    const groups = screen.getAllByRole('group');
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual([
      'Grants',
      'Donors',
      'Finances',
    ]);
  });

  it('puts every skill under its own workspace header', () => {
    renderMenu();
    const grants = screen.getByRole('group', { name: 'Grants' });
    expect(within(grants).getByText('/grant-draft')).toBeInTheDocument();
    expect(within(grants).getByText('/loi')).toBeInTheDocument();
    expect(within(grants).queryByText('/donor-brief')).toBeNull();
  });

  it('colours each header with that workspace tab accent, not a second palette', () => {
    renderMenu();
    for (const [label, workspace] of [
      ['Grants', 'grants'],
      ['Donors', 'donors'],
      ['Finances', 'financials'],
    ] as const) {
      const header = screen.getByRole('group', { name: label }).firstElementChild as HTMLElement;
      expect(header.style.color).toBe(asRgb(accentForTab(workspace)));
    }
  });

  it('tints the selected row with its own workspace accent', () => {
    // Index 0 is the first row in workspace order, which is a Grants row even
    // though a Financials skill was first in the input array.
    renderMenu(0);
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[0].style.background).toContain(asRgb(accentForTab('grants')));
    expect(options[0].style.borderLeftColor).toBe(asRgb(accentForTab('grants')));
  });

  it('leaves unselected rows neutral so nine accents are not lit at once', () => {
    renderMenu(0);
    const options = screen.getAllByRole('option');
    expect(options[1].style.background).toBe('transparent');
    expect(options[1].style.borderLeftColor).toBe('transparent');
  });

  it('numbers rows ACROSS groups, which is what the arrow keys walk', () => {
    // The flat index is what keeps the highlighted row and the selected index
    // in step; numbering within a group would desync them at the second header.
    const { onHover } = renderMenu(0);
    const options = screen.getAllByRole('option');
    fireEvent.mouseEnter(options[2]); // first Donors row, third overall
    expect(onHover).toHaveBeenCalledWith(2);
  });

  it('selects by token when a row is clicked', () => {
    const { onSelect } = renderMenu(0);
    fireEvent.click(screen.getByText('/donor-brief'));
    expect(onSelect).toHaveBeenCalledWith('donor-brief');
  });
});
