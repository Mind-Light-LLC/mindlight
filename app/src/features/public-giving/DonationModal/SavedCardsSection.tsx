import React from 'react';
import { FaBolt } from 'react-icons/fa';

interface SavedCard {
  id: string;
  brand?: string;
  last4?: string;
  expMonth?: number | string;
  expYear?: number | string;
  isDefault?: boolean;
}

interface SavedCardsSectionProps {
  loadingCards: boolean;
  hasSavedCards: boolean;
  savedCards: SavedCard[];
  selectedCard: string | null;
  setSelectedCard: (id: string) => void;
  handleQuickDonate: () => void;
  processing: boolean;
  finalAmount: number;
}

const SavedCardsSection = ({
  loadingCards,
  hasSavedCards,
  savedCards,
  selectedCard,
  setSelectedCard,
  handleQuickDonate,
  processing,
  finalAmount,
}: SavedCardsSectionProps) => {
  return (
    <>
      {/* ═══ SAVED CARDS — ONE-CLICK PATH ═══ */}
      {loadingCards && (
        <div
          style={{
            textAlign: 'center',
            padding: '1rem',
            color: '#555',
            fontSize: '0.7rem',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          Loading saved cards...
        </div>
      )}
      {!loadingCards && hasSavedCards && (
        <div style={{ marginBottom: '1rem' }}>
          <div
            style={{
              fontSize: '0.55rem',
              color: '#D4AF37',
              fontWeight: '900',
              letterSpacing: '2px',
              marginBottom: '0.5rem',
              fontFamily: '"Manrope", sans-serif',
            }}
          >
            YOUR SAVED CARDS
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
              marginBottom: '0.75rem',
            }}
          >
            {savedCards.map((card) => (
              <div
                key={card.id}
                onClick={() => setSelectedCard(card.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.6rem 0.8rem',
                  borderRadius: '10px',
                  background:
                    selectedCard === card.id ? 'rgba(212,175,55,0.08)' : 'rgba(255,255,255,0.02)',
                  border:
                    selectedCard === card.id
                      ? '1.5px solid rgba(212,175,55,0.4)'
                      : '1px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {/* Radio dot */}
                <div
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    border: `2px solid ${selectedCard === card.id ? '#D4AF37' : '#444'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {selectedCard === card.id && (
                    <div
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: '#D4AF37',
                      }}
                    />
                  )}
                </div>
                <div
                  style={{
                    padding: '0.15rem 0.4rem',
                    borderRadius: '4px',
                    background: '#111',
                    border: '1px solid rgba(212,175,55,0.15)',
                    color: '#D4AF37',
                    fontSize: '0.5rem',
                    fontWeight: '900',
                  }}
                >
                  {card.brand?.toUpperCase()}
                </div>
                <span
                  style={{
                    color: '#F5EFE0',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    letterSpacing: '1px',
                    fontFamily: '"Manrope", sans-serif',
                  }}
                >
                  •••• {card.last4}
                </span>
                <span
                  style={{
                    color: '#555',
                    fontSize: '0.6rem',
                    marginLeft: 'auto',
                    fontFamily: '"Manrope", sans-serif',
                  }}
                >
                  {card.expMonth}/{card.expYear}
                </span>
              </div>
            ))}
          </div>

          {/* One-Click Donate Button */}
          <button
            onClick={handleQuickDonate}
            disabled={processing}
            style={{
              width: '100%',
              padding: '1rem',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #27AE60, #1e8449)',
              color: '#fff',
              border: 'none',
              fontWeight: '900',
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.6rem',
              fontFamily: 'Manrope, sans-serif',
              boxShadow: '0 4px 20px rgba(39,174,96,0.25)',
              transition: 'all 0.3s',
              opacity: processing ? 0.7 : 1,
            }}
          >
            {processing ? (
              'PROCESSING...'
            ) : (
              <>
                <FaBolt size={14} /> DONATE ${finalAmount.toFixed(2)} INSTANTLY
              </>
            )}
          </button>

          {/* Divider */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
              margin: '1rem 0',
            }}
          >
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
            <span
              style={{
                color: '#555',
                fontSize: '0.6rem',
                fontWeight: '700',
                letterSpacing: '1px',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              OR
            </span>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
          </div>
        </div>
      )}
    </>
  );
};

export default SavedCardsSection;
