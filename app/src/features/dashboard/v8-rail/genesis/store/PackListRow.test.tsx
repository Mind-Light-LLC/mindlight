import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  SHARED_PACK_FIXTURES,
  STORE_BOARD_EXPECTED_COPY,
  STORE_BOARD_SELECTED_ID,
} from './storePackFixtures';
import { PackListRow } from './PackListRow';

const tutoringPack = SHARED_PACK_FIXTURES.find((p) => p.id === STORE_BOARD_SELECTED_ID)!;

describe('PackListRow', () => {
  it('renders field count, lock pill, field summary, and mapped chip', () => {
    const studentsList = tutoringPack.lists.find((l) => l.key === 'students')!;
    const { rerender } = render(
      <ul>
        <PackListRow
          list={studentsList}
          mapping={{ listKey: 'students', target: { kind: 'existing', recordSet: 'people' } }}
        />
      </ul>,
    );

    expect(screen.getByText('Students')).toBeInTheDocument();
    expect(screen.getByText('7 fields')).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.studentsLock)).toBeInTheDocument();
    expect(screen.getByText(STORE_BOARD_EXPECTED_COPY.studentsDescription)).toBeInTheDocument();
    expect(screen.getByText('Your People')).toBeInTheDocument();

    const sessionsList = tutoringPack.lists.find((l) => l.key === 'sessions')!;
    rerender(
      <ul>
        <PackListRow
          list={sessionsList}
          mapping={{ listKey: 'sessions', target: { kind: 'new' } }}
        />
      </ul>,
    );
    expect(screen.getByText('New list')).toBeInTheDocument();
    expect(screen.queryByText(/leads only/i)).toBeNull();
  });
});
