import React, { useState } from 'react';
import { Modal } from '@components/ui/Modal';
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';
import type { InvoiceRecord } from './types';

import AddVendorModal from './components/AddVendorModal';
import { useVendorsInvoicesSection } from './hooks/useVendorsInvoicesSection';
import InvoicesSection from './sections/InvoicesSection';
import VendorDirectorySection from './sections/VendorDirectorySection';
import VendorObligationPanel from './sections/VendorObligationPanel';
import VendorsKpiStrip from './sections/VendorsKpiStrip';
import WorkplaceBanner from './sections/WorkplaceBanner';

/* eslint-disable no-restricted-syntax -- Approved on-demand invoice tools, like Finance tabs. */
const AddInvoiceModal = React.lazy(() => import('./components/AddInvoiceModal'));
const VendorDetailPanel = React.lazy(() => import('./components/VendorDetailPanel'));
const FinanceApprovalReview = React.lazy(async () => ({
  default: (await import('../../../approvals/FinanceApprovalReview')).FinanceApprovalReview,
}));
/* eslint-enable no-restricted-syntax */

export interface VendorsInvoicesSectionProps {
  nonprofitId?: string;
}

const VendorsInvoicesBody = ({ nonprofitId }: VendorsInvoicesSectionProps) => {
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const {
    vendors,
    invoices,
    selectedVendor,
    selectedVendorId,
    setSelectedVendorId,
    showAddVendor,
    setShowAddVendor,
    showAddInvoice,
    setShowAddInvoice,
    saving,
    actionInvoiceId,
    loading,
    hasLoaded,
    loadError,
    writeError,
    setWriteError,
    fetchData,
    searchQuery,
    setSearchQuery,
    filterStatus,
    setFilterStatus,
    filteredInvoices,
    matchHistory,
    matchLabelByInvoiceId,
    totalPending,
    totalOverdue,
    totalPaidThisMonth,
    pendingInvoiceCount,
    handleAddVendor,
    handleSaveVendor,
    handleAddInvoice,
    handleLifecycleAction,
  } = useVendorsInvoicesSection({ nonprofitId });
  const reviewedInvoice = invoices.find((invoice) => invoice.id === reviewId);
  const readFailure = loadError && (
    <div role="alert">
      <p>
        {hasLoaded ? 'Invoice list may be out of date. ' : ''}
        {loadError}
      </p>
      <button type="button" onClick={() => void fetchData()} style={{ minHeight: 44 }}>
        Retry loading invoices
      </button>
    </div>
  );

  if (loading) {
    return (
      <div
        style={{ textAlign: 'center', padding: '4rem', color: 'var(--ml-color-text-muted, #888)' }}
      >
        <div style={{ fontSize: '0.9rem', fontWeight: '600' }}>Loading vendors & invoices...</div>
      </div>
    );
  }
  if (!hasLoaded) return readFailure;

  return (
    <div
      data-testid="vendors-invoices-workplace"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        maxHeight: 'calc(100vh - 140px)',
        overflowY: 'auto',
        paddingRight: 4,
        paddingBottom: '1.5rem',
      }}
    >
      <WorkplaceBanner />
      {readFailure}
      <VendorsKpiStrip
        totalPending={totalPending}
        totalOverdue={totalOverdue}
        totalPaidThisMonth={totalPaidThisMonth}
        pendingInvoiceCount={pendingInvoiceCount}
        vendorCount={vendors.length}
      />

      <VendorObligationPanel vendors={vendors} invoices={invoices} />

      {selectedVendor ? (
        <ViewErrorBoundary minimal onRetry={() => window.location.reload()}>
          <React.Suspense fallback={<p role="status">Loading vendor details…</p>}>
            <VendorDetailPanel
              vendor={selectedVendor}
              matchHistory={matchHistory}
              saving={saving}
              onBack={() => setSelectedVendorId(null)}
              onSave={handleSaveVendor}
              onAddInvoice={() => {
                setEditingInvoice(null);
                setWriteError(null);
                setShowAddInvoice(true);
              }}
            />
          </React.Suspense>
        </ViewErrorBoundary>
      ) : (
        <VendorDirectorySection
          vendors={vendors}
          selectedVendorId={selectedVendorId}
          onSelectVendor={(v) => setSelectedVendorId(v.id)}
          onOpenAddVendor={() => setShowAddVendor(true)}
        />
      )}

      <InvoicesSection
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filterStatus={filterStatus}
        onFilterStatusChange={setFilterStatus}
        filteredInvoices={filteredInvoices}
        matchLabelByInvoiceId={matchLabelByInvoiceId}
        actionInvoiceId={actionInvoiceId}
        onLifecycleAction={handleLifecycleAction}
        onReview={(invoice) => setReviewId(invoice.id)}
        vendorScoped={Boolean(selectedVendorId)}
      />

      <AddVendorModal
        isOpen={showAddVendor}
        onClose={() => setShowAddVendor(false)}
        onAdd={handleAddVendor}
        saving={saving}
      />
      {showAddInvoice && (
        <ViewErrorBoundary minimal onRetry={() => window.location.reload()}>
          <React.Suspense
            fallback={
              <Modal isOpen onClose={() => setShowAddInvoice(false)} aria-label="Invoice details">
                <Modal.Body padding="md">
                  <p role="status">Loading invoice form…</p>
                  <button
                    type="button"
                    onClick={() => setShowAddInvoice(false)}
                    style={{ minHeight: 44 }}
                  >
                    Cancel
                  </button>
                </Modal.Body>
              </Modal>
            }
          >
            <AddInvoiceModal
              isOpen
              vendorName={editingInvoice?.vendors?.name || selectedVendor?.name || 'Vendor'}
              saving={saving}
              invoice={editingInvoice}
              error={writeError}
              onClose={() => setShowAddInvoice(false)}
              onAdd={(form) => void handleAddInvoice(form, editingInvoice)}
            />
          </React.Suspense>
        </ViewErrorBoundary>
      )}
      {reviewId && nonprofitId && (
        <Modal
          isOpen
          onClose={() => setReviewId(null)}
          size="lg"
          aria-label="Invoice approval review"
        >
          <Modal.Header title="Invoice approval review">
            <button
              type="button"
              onClick={() => setReviewId(null)}
              style={{ minHeight: 44, background: 'transparent', border: 0, color: 'inherit' }}
            >
              Close
            </button>
          </Modal.Header>
          <Modal.Body padding="md">
            <ViewErrorBoundary minimal onRetry={() => window.location.reload()}>
              <React.Suspense fallback={<p role="status">Loading approval review…</p>}>
                <FinanceApprovalReview
                  subject={{ nonprofitId, entityType: 'invoice', entityId: reviewId }}
                  onRecorded={async () => {
                    if (!(await fetchData()))
                      throw new Error('Reload the invoice list to see updated rows.');
                  }}
                  onEdit={
                    reviewedInvoice && reviewedInvoice.status !== 'paid'
                      ? (state) => {
                          if (state.content.entity_type !== 'invoice') return;
                          setEditingInvoice({
                            ...reviewedInvoice,
                            ...state.content.subject,
                            vendors: {
                              name: state.content.vendor.name,
                              category: state.content.vendor.category,
                            },
                          });
                          setReviewId(null);
                          setWriteError(null);
                          setShowAddInvoice(true);
                        }
                      : undefined
                  }
                />
              </React.Suspense>
            </ViewErrorBoundary>
          </Modal.Body>
        </Modal>
      )}
    </div>
  );
};

const VendorsInvoicesSection = (props: VendorsInvoicesSectionProps) => (
  <VendorsInvoicesBody key={props.nonprofitId} {...props} />
);
export default VendorsInvoicesSection;
