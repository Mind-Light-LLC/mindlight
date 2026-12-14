import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TemplateBankTab } from './TemplateBankTab';
import { PROGRAM_TEMPLATES } from './catalog';

describe('TemplateBankTab', () => {
  it('renders templates with the Board 41 preview panel and Describe it option', () => {
    render(<TemplateBankTab onUseTemplate={vi.fn()} onStartBlank={vi.fn()} />);

    expect(screen.getByText(PROGRAM_TEMPLATES[0].title)).toBeTruthy();
    expect(screen.getByText('WHAT THE TEMPLATE SETS UP')).toBeInTheDocument();
    expect(screen.getByText('Your own')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Describe it' })).toBeInTheDocument();
    expect(screen.getAllByTestId('template-surface-preview')).toHaveLength(
      PROGRAM_TEMPLATES.length,
    );
  });

  it('filters the list by use case', () => {
    render(<TemplateBankTab onUseTemplate={vi.fn()} onStartBlank={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Food security' }));

    const foodCount = PROGRAM_TEMPLATES.filter((t) => t.useCase === 'food').length;
    expect(screen.getAllByTestId('template-surface-preview')).toHaveLength(foodCount);
  });

  it('hands the chosen template back on Use template / Start from this', () => {
    const onUseTemplate = vi.fn();
    render(<TemplateBankTab onUseTemplate={onUseTemplate} onStartBlank={vi.fn()} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Use template' })[0]);

    expect(onUseTemplate).toHaveBeenCalledWith(PROGRAM_TEMPLATES[0]);
  });

  it('calls onStartBlank when Describe it is clicked', () => {
    const onStartBlank = vi.fn();
    render(<TemplateBankTab onUseTemplate={vi.fn()} onStartBlank={onStartBlank} />);

    fireEvent.click(screen.getByRole('button', { name: 'Describe it' }));
    expect(onStartBlank).toHaveBeenCalledTimes(1);
  });

  it('blocks creating when the plan program limit is reached', () => {
    const onUseTemplate = vi.fn();
    render(<TemplateBankTab onUseTemplate={onUseTemplate} onStartBlank={vi.fn()} atLimit />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Use template' })[0]);

    expect(onUseTemplate).not.toHaveBeenCalled();
  });
});
