import { createRef } from 'react';
import { DndContext } from '@dnd-kit/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '@components/ui/Modal';
import { V8CardTray } from './V8CardTray';

function renderTray(onBuildWithPhil?: (prompt: string) => void) {
  const anchor = createRef<HTMLDivElement>();
  return render(
    <DndContext>
      <div ref={anchor} />
      <V8CardTray
        page="donors"
        viewer={{ tier: 0, role: 'owner' }}
        cards={[]}
        anchor={anchor}
        onAdd={vi.fn()}
        onReset={vi.fn()}
        onDone={vi.fn()}
        onBuildWithPhil={onBuildWithPhil}
        ModalComp={Modal}
      />
    </DndContext>,
  );
}

describe('V8CardTray', () => {
  it('hides Build with Phil when onBuildWithPhil is omitted', () => {
    renderTray();
    expect(screen.queryByTestId('grid-build')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('calls onBuildWithPhil in-place without dispatching open-phil', () => {
    const onOpenPhil = vi.fn();
    window.addEventListener('open-phil', onOpenPhil);
    const onBuild = vi.fn();

    renderTray(onBuild);
    fireEvent.click(screen.getByTestId('grid-build'));
    expect(screen.getByTestId('grid-style-auto').getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('What should this card do?'), {
      target: { value: '  Pie chart of top donors  ' },
    });
    fireEvent.click(screen.getByTestId('grid-build-draft'));

    expect(onBuild).toHaveBeenCalledWith('Pie chart of top donors');
    expect(onOpenPhil).not.toHaveBeenCalled();
    window.removeEventListener('open-phil', onOpenPhil);
  });

  it('appends selected card style suffix via aria-pressed pills and form submission', () => {
    const onBuild = vi.fn();
    renderTray(onBuild);

    fireEvent.click(screen.getByTestId('grid-build'));
    fireEvent.click(screen.getByTestId('grid-style-sankey'));
    expect(screen.getByTestId('grid-style-sankey').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('grid-style-auto').getAttribute('aria-pressed')).toBe('false');

    fireEvent.change(screen.getByLabelText('What should this card do?'), {
      target: { value: 'Show revenue to programs' },
    });
    fireEvent.click(screen.getByTestId('grid-build-draft'));
    expect(onBuild).toHaveBeenCalledWith('Show revenue to programs as a sankey flow chart');
  });

  it('renders semantic Card style fieldset with Task button and Let Phil decide pills', () => {
    const onBuild = vi.fn();
    renderTray(onBuild);
    fireEvent.click(screen.getByTestId('grid-build'));
    expect(screen.getByRole('group', { name: 'Card style' }).tagName.toLowerCase()).toBe(
      'fieldset',
    );
    const autoPill = screen.getByRole('button', { name: 'Let Phil decide' });
    const taskPill = screen.getByTestId('grid-style-task');
    expect(autoPill.getAttribute('aria-pressed')).toBe('true');
    expect(taskPill.textContent).toBe('Task button');
    fireEvent.click(taskPill);
    expect(taskPill.getAttribute('aria-pressed')).toBe('true');
    expect(autoPill.getAttribute('aria-pressed')).toBe('false');
    fireEvent.change(screen.getByLabelText('What should this card do?'), {
      target: { value: 'Send monthly thank-you notes' },
    });
    fireEvent.click(screen.getByTestId('grid-build-draft'));
    expect(onBuild).toHaveBeenCalledWith(
      'Send monthly thank-you notes as an automated task button',
    );
  });
});
