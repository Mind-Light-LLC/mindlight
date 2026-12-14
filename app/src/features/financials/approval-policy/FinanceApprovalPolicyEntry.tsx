import React, { Suspense, lazy, useState, type CSSProperties } from 'react';
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';

// eslint-disable-next-line no-restricted-syntax -- Load configuration only after the explicit Approval rules action.
const PolicyDialog = lazy(() => import('./FinanceApprovalPolicyDialog'));
const buttonStyle: CSSProperties = {
  minHeight: 44,
  padding: '0.65rem 1rem',
  borderRadius: 10,
  font: 'inherit',
  fontWeight: 600,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-elev-2)',
  color: 'var(--ml-color-text-primary)',
};

export default function FinanceApprovalPolicyEntry({
  nonprofitId,
}: {
  nonprofitId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!nonprofitId) return null;
  return (
    <>
      <button type="button" style={buttonStyle} onClick={() => setOpen((value) => !value)}>
        {open ? 'Close approval rules' : 'Approval rules'}
      </button>
      {open && (
        <ViewErrorBoundary
          minimal
          viewName="Approval rules"
          onRetry={() => window.location.reload()}
        >
          <Suspense fallback={<p role="status">Loading approval settings...</p>}>
            <PolicyDialog nonprofitId={nonprofitId} onClose={() => setOpen(false)} />
          </Suspense>
        </ViewErrorBoundary>
      )}
    </>
  );
}
