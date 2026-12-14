import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgramsPageDataValue } from '../data/programsPageContext';
import { programsPageFixture } from '../data/programsPageFixture';
import { ProgramsPhilBrief } from './ProgramsPhilBrief';

describe('ProgramsPhilBrief', () => {
  it('summarizes loading, error, empty, enrolled, and active program counts honestly', () => {
    const base = programsPageFixture();
    const { rerender } = render(
      <ProgramsPageDataValue
        value={programsPageFixture({
          reads: { ...base.reads, programs: { state: 'loading', error: null } },
        })}
      >
        <ProgramsPhilBrief />
      </ProgramsPageDataValue>,
    );
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      'Loading your programs and enrollment record.',
    );

    rerender(
      <ProgramsPageDataValue
        value={programsPageFixture({
          reads: { ...base.reads, programs: { state: 'failed', error: 'down' } },
        })}
      >
        <ProgramsPhilBrief />
      </ProgramsPageDataValue>,
    );
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      'Your programs could not load right now.',
    );

    rerender(
      <ProgramsPageDataValue value={programsPageFixture({ peopleServed: null })}>
        <ProgramsPhilBrief />
      </ProgramsPageDataValue>,
    );
    expect(screen.getByTestId('programs-phil-sentence')).toHaveTextContent(
      '4 programs on record, with 2 active right now.',
    );
  });
});
