import React from 'react';
import { FaLock, FaExternalLinkAlt, FaCreditCard } from 'react-icons/fa';
import Modal from '@components/ui/Modal';
import { useDonationModal } from './useDonationModal';
import DonationSuccessView from './DonationSuccessView';
import AllocationSelector from './AllocationSelector';
import AmountSelector from './AmountSelector';
import FrequencySelector from './FrequencySelector';
import CoverFeeToggle from './CoverFeeToggle';
import { FREQUENCY_SUFFIX } from './constants';
import SavedCardsSection from './SavedCardsSection';
import WalletPaySection from './WalletPaySection';
import { OrgLogo } from '@components/ui';

interface Classification {
  id: string;
  label: string;
  sub?: string;
}

interface DonationModalProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitName?: string;
  nonprofitId?: string;
  nonprofitLogo?: string;
  defaultAmount?: number;
  defaultClassification?: string;
  fundClassifications?: Classification[];
}

const DonationModal = ({
  isOpen,
  onClose,
  nonprofitName = 'Mind Light',
  nonprofitId,
  nonprofitLogo,
  defaultAmount = 50,
  defaultClassification = 'General Fund',
  fundClassifications,
}: DonationModalProps) => {
  const {
    amount,
    setAmount,
    processing,
    coverFee,
    setCoverFee,
    selectedClassification,
    setSelectedClassification,
    frequency,
    setFrequency,
    isRecurring,
    savedCards,
    selectedCard,
    setSelectedCard,
    loadingCards,
    donationSuccess,
    successAmount,
    fee,
    finalName,
    hasSavedCards,
    finalAmount,
    handleQuickDonate,
    handleCheckout,
    donorId,
    donorDisplayName,
    donorEmail,
    handleWalletSuccess,
    handleWalletError,
  } = useDonationModal({
    isOpen,
    nonprofitName,
    nonprofitId,
    defaultAmount,
    defaultClassification,
  });

  if (!isOpen) return null;

  const CLASSIFICATIONS: Classification[] = fundClassifications || [
    { id: 'general', label: 'General Fund', sub: 'Unrestricted Support' },
  ];

  // ── Success State ────────────────────────────────────────────────
  if (donationSuccess) {
    return (
      <DonationSuccessView onClose={onClose} successAmount={successAmount} finalName={finalName} />
    );
  }

  return (
    <Modal isOpen onClose={onClose} variant="giving" size="md">
      <Modal.Header
        title={
          <span
            style={{
              fontFamily: 'Manrope, sans-serif',
              color: '#D4AF37',
              textTransform: 'uppercase',
              fontSize: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
            }}
          >
            <FaLock size={14} /> DONATIONS BOARD
          </span>
        }
        subtitle={`Support ${finalName}`}
        onClose={onClose}
      />
      <Modal.Body padding="lg" className="hide-scrollbar">
        {nonprofitLogo && (
          // Hotlinked from the org's own site in almost every case, so a dead
          // URL collapses rather than showing a donor a broken glyph mid-gift.
          <OrgLogo
            src={nonprofitLogo}
            alt={nonprofitName}
            fallback={null}
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '12px',
              background: 'white',
              objectFit: 'contain',
              padding: '5px',
              marginBottom: '1.5rem',
            }}
          />
        )}

        {/* ALLOCATION SELECTOR */}
        <AllocationSelector
          classifications={CLASSIFICATIONS}
          selectedClassification={selectedClassification}
          setSelectedClassification={setSelectedClassification}
        />

        {/* AMOUNT SELECTOR */}
        <AmountSelector amount={amount} setAmount={setAmount} />

        {/* GIFT FREQUENCY — once / monthly / quarterly / yearly */}
        <FrequencySelector frequency={frequency} setFrequency={setFrequency} />

        {/* Cover the Fee Toggle */}
        <CoverFeeToggle
          coverFee={coverFee}
          setCoverFee={setCoverFee}
          fee={fee}
          finalAmount={finalAmount}
        />

        {/*
          Wallets and saved cards are one-time rails: the first confirms a
          PaymentIntent, the second charges one. Neither opens a subscription, so
          a recurring selection withdraws them and leaves only the Checkout
          redirect, which the Edge builds in subscription mode.
        */}
        {!isRecurring && (
          <>
            {/* WALLETS — Apple Pay / Google Pay / Link (hidden when unavailable) */}
            <WalletPaySection
              nonprofitId={nonprofitId}
              amountDollars={finalAmount}
              donorId={donorId}
              donorName={donorDisplayName}
              donorEmail={donorEmail}
              fundClassification={selectedClassification}
              disabled={processing}
              onSuccess={handleWalletSuccess}
              onError={handleWalletError}
            />

            {/* SAVED CARDS — ONE-CLICK PATH */}
            <SavedCardsSection
              loadingCards={loadingCards}
              hasSavedCards={!!hasSavedCards}
              savedCards={savedCards}
              selectedCard={selectedCard}
              setSelectedCard={setSelectedCard}
              handleQuickDonate={handleQuickDonate}
              processing={processing}
              finalAmount={finalAmount}
            />
          </>
        )}

        {/* Fallback: Stripe Checkout redirect */}
        <button
          onClick={handleCheckout}
          disabled={processing}
          className="glass-button bubbliefied gold"
          style={{
            width: '100%',
            justifyContent: 'center',
            padding: '1rem',
            fontSize: '0.95rem',
            gap: '0.6rem',
            // Only de-emphasised when it is the secondary path, which it is not
            // once the saved-card section is withdrawn for a recurring gift.
            opacity: !isRecurring && hasSavedCards ? 0.6 : 1,
          }}
        >
          {processing ? (
            'REDIRECTING TO STRIPE...'
          ) : isRecurring ? (
            // State the commitment on the button. A donor should never learn the
            // cadence they signed up for from a receipt.
            <>
              {`GIVE $${finalAmount.toFixed(2)}${FREQUENCY_SUFFIX[frequency].toUpperCase()}`}{' '}
              <FaExternalLinkAlt size={12} />
            </>
          ) : (
            <>
              {hasSavedCards ? (
                <>
                  <FaCreditCard size={12} /> USE DIFFERENT CARD
                </>
              ) : (
                <>
                  CONTINUE TO PAYMENT <FaExternalLinkAlt size={12} />
                </>
              )}
            </>
          )}
        </button>
        <div style={{ textAlign: 'center', marginTop: '1rem' }}>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#666',
              fontSize: '0.75rem',
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Cancel
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
};

export default DonationModal;
