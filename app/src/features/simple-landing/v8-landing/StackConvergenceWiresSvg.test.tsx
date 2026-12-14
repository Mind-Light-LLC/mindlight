import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ORG_TASK_POOLS } from './stackConvergenceTasksData';
import { StackConvergenceWiresSvg } from './StackConvergenceWiresSvg';

describe('StackConvergenceWiresSvg', () => {
  it('renders incoming and outgoing glassmorphic wire paths', () => {
    const firstPool = Object.values(ORG_TASK_POOLS)[0] ?? [];
    const { container } = render(<StackConvergenceWiresSvg visibleTasks={firstPool.slice(0, 6)} />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelectorAll('path').length).toBeGreaterThan(20);
  });
});
