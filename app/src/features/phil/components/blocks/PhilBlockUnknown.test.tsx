import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilBlockUnknown } from './PhilBlockUnknown';
import type { PhilBlock } from '@/types/philEnvelope';

describe('PhilBlockUnknown', () => {
  it('renders the fallback for an unknown kind without throwing and without a blank node', () => {
    // A future kind the client does not know yet.
    const block = { kind: 'chart', data: {} } as unknown as PhilBlock;
    render(<PhilBlockUnknown block={block} />);
    const node = screen.getByTestId('phil-block-unknown');
    expect(node).toBeInTheDocument();
    expect(node).toHaveTextContent('Unsupported block');
    expect(node).toHaveTextContent('chart');
  });

  it('surfaces a plain-text body when the unknown block carries one', () => {
    const block = { kind: 'mystery', text: 'best-effort body' } as unknown as PhilBlock;
    render(<PhilBlockUnknown block={block} />);
    expect(screen.getByTestId('phil-block-unknown')).toHaveTextContent('best-effort body');
  });
});
