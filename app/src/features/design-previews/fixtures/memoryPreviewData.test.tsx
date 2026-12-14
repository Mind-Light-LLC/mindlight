import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryPreviewProvider, useMemoryPreview } from './memoryPreviewData';

function Probe() {
  const state = useMemoryPreview();
  return (
    <div>
      <span data-testid="counts">{`${state.candidates.length}:${state.assets.length}:${state.foundedYear ?? 'none'}`}</span>
      <button type="button" onClick={() => state.confirmCandidate('cand-founded')}>
        confirm
      </button>
      <button type="button" onClick={() => state.skipCandidate('cand-audit-net')}>
        skip
      </button>
      <button type="button" onClick={() => state.addUploadedAsset('Photo.jpg', 'Photo', true)}>
        upload
      </button>
    </div>
  );
}

describe('memoryPreviewData', () => {
  it('manages candidate confirmations, skips, and uploaded assets', () => {
    render(
      <MemoryPreviewProvider>
        <Probe />
      </MemoryPreviewProvider>,
    );
    expect(screen.getByTestId('counts')).toHaveTextContent('4:8:none');
    fireEvent.click(screen.getByText('confirm'));
    expect(screen.getByTestId('counts')).toHaveTextContent('3:8:2014');
    fireEvent.click(screen.getByText('skip'));
    fireEvent.click(screen.getByText('upload'));
    expect(screen.getByTestId('counts')).toHaveTextContent('2:9:2014');
  });
});
