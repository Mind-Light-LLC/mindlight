import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CalendarMatrixBody, KanbanBoardBody } from './expandedBoards';
import { expandedFixtures } from './expandedStencilFixtures';

describe('expandedBoards', () => {
  it('routes calendar event clicks through onSelectItem', () => {
    const onSelectItem = vi.fn();
    render(
      <CalendarMatrixBody
        model={expandedFixtures(false)['calendar-matrix']}
        onSelectItem={onSelectItem}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Sunrise Pantry/ }));
    expect(onSelectItem).toHaveBeenCalledWith('e1');
  });

  it('routes kanban card clicks through onSelectItem', () => {
    const onSelectItem = vi.fn();
    render(
      <KanbanBoardBody
        model={expandedFixtures(false)['kanban-board']}
        onSelectItem={onSelectItem}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Wells Fargo Foundation/ }));
    expect(onSelectItem).toHaveBeenCalledWith('k2');
  });
});
