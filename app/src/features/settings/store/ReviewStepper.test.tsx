import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewStepper } from './ReviewStepper';
import { STORE_REVIEW_STEPS } from './storeSharingTypes';

describe('ReviewStepper', () => {
  afterEach(cleanup);

  it.each(STORE_REVIEW_STEPS)(
    'marks %s as the single current step with screen-reader state',
    (status) => {
      render(<ReviewStepper status={status} />);
      const list = screen.getByRole('list', { name: 'Review status' });
      const currentItems = Array.from(list.querySelectorAll('li[aria-current="step"]'));
      expect(currentItems).toHaveLength(1);
      expect(currentItems[0].textContent).toContain('(current step)');

      const stepIndex = STORE_REVIEW_STEPS.indexOf(status);
      const completed = screen.queryAllByText(/\(completed\)/);
      const pending = screen.queryAllByText(/\(not reached yet\)/);
      expect(completed).toHaveLength(stepIndex);
      expect(pending).toHaveLength(STORE_REVIEW_STEPS.length - 1 - stepIndex);
    },
  );
});
