import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorldLensPhilSheet } from './WorldLensPhilSheet';
import type { WorldLensAskState } from '../hooks/useWorldLensAsk';

const READY: WorldLensAskState = {
  status: 'ready',
  question: 'Where are girls least likely to finish school?',
  error: null,
  minimized: false,
  answer: {
    question: 'Where are girls least likely to finish school?',
    headline:
      'Girls finishing primary school is lowest in Niger and Chad: 33% to 38% (World Bank, 2022).',
    body: 'I moved the map there. 1 organization on Mind Light work in these 2 countries.',
    placeNames: ['Niger', 'Chad'],
    camera: { center: [12, 17], zoom: 3.8 },
    responders: [
      {
        id: 'org-1',
        name: 'Geneva Learning Foundation',
        category: 'Education',
        place: 'Niamey, Niger',
        basis: 'declared',
      },
    ],
    moreCount: 0,
    publicRecords: 'OCHA 3W and IATI are not read in this build.',
    receipts: ['Read World Bank SE.PRM.CMPT.FE.ZS for 180 countries, 2022'],
    gaps: ['No data for 2 places; left unshaded.'],
    followUps: ['Who is working in Niger?'],
  },
};

const noop = { onDismiss: vi.fn(), onToggleMinimized: vi.fn() };

describe('WorldLensPhilSheet', () => {
  it('shows the question, the headline, a responder with Give, every receipt line and the gap', () => {
    const onSelect = vi.fn();
    render(
      <WorldLensPhilSheet state={READY} onAsk={vi.fn()} onSelectResponder={onSelect} {...noop} />,
    );
    expect(screen.getByText(READY.question)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /lowest in Niger and Chad/ })).toBeInTheDocument();
    expect(
      screen.getByText('Read World Bank SE.PRM.CMPT.FE.ZS for 180 countries, 2022'),
    ).toBeInTheDocument();
    expect(screen.getByText('No data for 2 places; left unshaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Give' }));
    expect(onSelect).toHaveBeenCalledWith('org-1');
  });

  it('asks a follow-up chip and the typed question through the same path, and minimizes to the capsule', () => {
    const onAsk = vi.fn();
    const { rerender } = render(
      <WorldLensPhilSheet state={READY} onAsk={onAsk} onSelectResponder={vi.fn()} {...noop} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Who is working in Niger?' }));
    expect(onAsk).toHaveBeenCalledWith('Who is working in Niger?');
    const input = screen.getByRole('textbox', { name: 'Ask Phil' });
    fireEvent.change(input, { target: { value: 'Births per woman in Niger' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(onAsk).toHaveBeenLastCalledWith('Births per woman in Niger');
    rerender(
      <WorldLensPhilSheet
        state={{ ...READY, minimized: true }}
        onAsk={onAsk}
        onSelectResponder={vi.fn()}
        {...noop}
      />,
    );
    expect(screen.getByRole('button', { name: /Phil Ask about Niger/ })).toBeInTheDocument();
  });

  it('states a failed answer as an alert with a retry', () => {
    const onAsk = vi.fn();
    render(
      <WorldLensPhilSheet
        state={{
          status: 'error',
          question: 'Who is working in Narnia?',
          answer: null,
          error: 'Unknown place "Narnia".',
          minimized: false,
        }}
        onAsk={onAsk}
        onSelectResponder={vi.fn()}
        {...noop}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Unknown place "Narnia".');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onAsk).toHaveBeenCalledWith('Who is working in Narnia?');
  });
});
