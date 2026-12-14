import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  IntegrationProvenanceFooter,
  WORKSPACE_CITATION_COLORS,
} from './IntegrationProvenanceFooter';
import { INTEGRATIONS_A } from './integrationsDataA';

describe('IntegrationProvenanceFooter', () => {
  it('highlights both quote pills and provenance rows in workspace colors on hover and focus', () => {
    const active = INTEGRATIONS_A[0];
    render(<IntegrationProvenanceFooter active={active} />);

    expect(screen.getByText(`How Phil cites ${active.title} in an answer`)).toBeInTheDocument();

    const pillButtons = screen.getAllByRole('button');
    expect(pillButtons.length).toBeGreaterThan(0);

    const firstRow = screen.getByText(active.provCards[0].label).parentElement!;
    const firstRoomPalette = WORKSPACE_CITATION_COLORS[active.provCards[0].room];
    expect(firstRow).toHaveAttribute('data-room', active.provCards[0].room);

    fireEvent.mouseEnter(pillButtons[0]);
    expect(firstRow.style.transform).toBe('translateX(4px)');
    expect(firstRow.style.background).toBe(firstRoomPalette.softBg);

    fireEvent.mouseLeave(pillButtons[0]);
    expect(firstRow.style.transform).toBe('none');

    fireEvent.mouseEnter(firstRow);
    expect(firstRow.style.transform).toBe('translateX(4px)');
    expect(pillButtons[0].style.background).toBe(firstRoomPalette.softBg);

    fireEvent.mouseLeave(firstRow);
    expect(firstRow.style.transform).toBe('none');

    fireEvent.focus(pillButtons[0]);
    expect(firstRow.style.transform).toBe('translateX(4px)');

    fireEvent.blur(pillButtons[0]);
    expect(firstRow.style.transform).toBe('none');
  });
});
