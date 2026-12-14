import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { V8ViewCardPopup, type V8ViewCardPopupProps } from './V8ViewCardPopup';
import type { ViewMarkKind, ViewerScopeKind } from './viewNormalize';

describe('V8ViewCardPopup', () => {
  it('locks public sharing for non-leaders and switches marks and scopes', () => {
    const onChangeMark = vi.fn<(m: ViewMarkKind) => void>();
    const onChangeViewerScope = vi.fn<(s: ViewerScopeKind) => void>();
    const props: V8ViewCardPopupProps = {
      descriptor: {
        title: 'Grant timeline',
        mark: 'gantt',
        dataset: 'grants_portfolio',
        detailLevel: 'records',
      },
      snapshot: {},
      viewerScope: 'all_allowed',
      sharedPublicly: false,
      canLead: false,
      orgVerified: true,
      onChangeMark,
      onChangeViewerScope,
    };
    render(<V8ViewCardPopup {...props} />);
    expect(screen.getByText('Only leadership can share cards publicly')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bars' }));
    fireEvent.click(screen.getByRole('button', { name: 'Directors & up' }));
    expect([onChangeMark.mock.calls[0]?.[0], onChangeViewerScope.mock.calls[0]?.[0]]).toEqual([
      'bars',
      'directors_and_up',
    ]);
  });

  it('renders the dataset-specific Add details capture section and fires onAddRecord', () => {
    const onAddRecord = vi.fn();
    render(
      <V8ViewCardPopup
        descriptor={{
          title: 'Program enrollment',
          mark: 'bars',
          dataset: 'programs_enrollment',
          detailLevel: 'records',
        }}
        snapshot={{}}
        viewerScope="all_allowed"
        sharedPublicly={false}
        canLead
        orgVerified
        onAddRecord={onAddRecord}
      />,
    );
    expect(screen.getByTestId('v8-view-card-capture')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add enrollment' }));
    expect(onAddRecord).toHaveBeenCalledWith('programs_enrollment');
  });
});
