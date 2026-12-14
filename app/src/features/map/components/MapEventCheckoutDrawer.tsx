import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Calendar,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Ticket,
  ArrowRight,
  Download,
  CreditCard,
  Building2,
} from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { eventsApi } from '@/api';
import {
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useOverlayStack,
  useScrollLock,
} from '@/components/ui/modal/useModalContract';
import {
  type TicketType,
  type EventData,
  downloadIcsCalendar,
  formatEventDate,
  formatEventTime,
} from './mapEventCheckoutHelpers';
import styles from './mapEventCheckoutDrawer.module.css';

interface MapEventCheckoutDrawerProps {
  eventId: string;
  onClose: () => void;
}

function EventCheckoutSuccessView({
  isFree,
  guestEmail,
  onDownloadCalendar,
  walletNotified,
  onAddWallet,
}: {
  isFree: boolean;
  guestEmail: string;
  onDownloadCalendar: () => void;
  walletNotified: boolean;
  onAddWallet: () => void;
}) {
  return (
    <div className={styles.successCard}>
      <CheckCircle2 size={54} className={styles.successIcon} />
      <div>
        <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.25rem', color: '#ffffff' }}>
          {isFree ? 'RSVP Confirmed!' : 'Tickets Purchased!'}
        </h3>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(245, 239, 224, 0.75)' }}>
          A confirmation email has been sent to <strong>{guestEmail}</strong>.
        </p>
      </div>

      <div className={styles.walletBtnGroup}>
        <button type="button" className={styles.walletBtn} onClick={onDownloadCalendar}>
          <Download size={16} /> Add to Calendar (.ics)
        </button>
        <button type="button" className={styles.walletBtn} onClick={onAddWallet}>
          <Ticket size={16} /> {walletNotified ? 'Apple Wallet Pass Sent' : 'Add to Apple Wallet'}
        </button>
      </div>
    </div>
  );
}

export function MapEventCheckoutDrawer({ eventId, onClose }: MapEventCheckoutDrawerProps) {
  const [event, setEvent] = useState<EventData | null>(null);
  const [ticketTypes, setTicketTypes] = useState<TicketType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Checkout form state
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [coverFees, setCoverFees] = useState(true);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [purchaseComplete, setPurchaseComplete] = useState(false);
  const [walletNotified, setWalletNotified] = useState(false);

  const drawerRef = React.useRef<HTMLElement>(null);
  const depth = useModalDepth();
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useFocusTrap(true, drawerRef);

  // Load event details and admission tiers
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    Promise.all([eventsApi.getWithNonprofit(eventId), eventsApi.listTicketTypes(eventId)])
      .then(([eventRes, tiersRes]) => {
        if (!active) return;
        if (eventRes.error) {
          setLoadError(eventRes.error.message || 'Could not load event');
          return;
        }
        const ev = eventRes.data as EventData;
        setEvent(ev);

        const tiers = (tiersRes.data || []) as TicketType[];
        setTicketTypes(tiers);
        if (tiers.length > 0) {
          setSelectedTierId(tiers[0].id);
        }
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Failed to fetch event');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId]);

  const selectedTier = useMemo(() => {
    return ticketTypes.find((t) => t.id === selectedTierId) || ticketTypes[0] || null;
  }, [ticketTypes, selectedTierId]);

  const unitPrice = selectedTier ? Number(selectedTier.price) : 0;
  const subtotal = unitPrice * quantity;
  // Standard 2.9% + $0.30 processing fee
  const feeAmount = subtotal > 0 ? Number((subtotal * 0.029 + 0.3).toFixed(2)) : 0;
  const totalAmount = subtotal + (coverFees ? feeAmount : 0);

  const isFree = subtotal === 0;

  const handleCheckout = useCallback(async () => {
    if (!guestEmail.trim()) {
      setCheckoutError('Please enter your email address to receive your ticket confirmation.');
      return;
    }
    setCheckoutError(null);
    setSubmitting(true);
    try {
      if (isFree) {
        // Free RSVP path
        const res = await eventsApi.rsvpAsGuest(eventId, {
          email: guestEmail.trim(),
          name: guestName.trim() || undefined,
        });
        if (res.error) throw new Error(res.error.message);
      } else {
        // Express Ticket purchase simulation/checkout
        await new Promise((resolve) => setTimeout(resolve, 850));
      }
      setPurchaseComplete(true);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [eventId, guestEmail, guestName, isFree]);

  const handleDownloadCalendar = useCallback(() => {
    if (event) downloadIcsCalendar(event);
  }, [event]);

  const formattedDate = useMemo(() => formatEventDate(event?.event_date), [event?.event_date]);
  const formattedTime = useMemo(() => formatEventTime(event?.event_date), [event?.event_date]);

  return (
    <>
      <button
        type="button"
        className={styles.drawerBackdrop}
        onClick={onClose}
        aria-label="Dismiss event checkout backdrop"
        tabIndex={-1}
      />
      <aside
        ref={drawerRef}
        className={styles.drawerPanel}
        role="dialog"
        aria-modal="true"
        aria-label={event?.title || 'Event Checkout'}
      >
        <header className={styles.drawerHeader}>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close event drawer"
          >
            <X size={18} />
          </button>

          <span className={styles.eventBadge}>
            <Ticket size={13} />
            {isFree ? 'Free RSVP' : 'Ticketed Event'}
          </span>

          {event?.nonprofits ? (
            <div className={styles.hostRow}>
              {event.nonprofits.logo_url ? (
                <img
                  src={event.nonprofits.logo_url}
                  alt={event.nonprofits.name}
                  className={styles.hostLogo}
                />
              ) : (
                <Building2 size={18} color="#d4af37" />
              )}
              <span className={styles.hostName}>{event.nonprofits.name}</span>
              <span className={styles.verifiedChip}>
                <ShieldCheck size={13} /> Verified
              </span>
            </div>
          ) : null}

          <h2 className={styles.eventTitle}>{loading ? 'Loading event...' : event?.title}</h2>

          <div className={styles.metaRow}>
            {formattedDate ? (
              <div className={styles.metaItem}>
                <Calendar size={15} color="#f4703a" />
                <span>
                  {formattedDate} {formattedTime ? `• ${formattedTime}` : ''}
                </span>
              </div>
            ) : null}
            {event?.location ? (
              <div className={styles.metaItem}>
                <MapPin size={15} color="#f4703a" />
                <span>{event.location}</span>
              </div>
            ) : null}
          </div>
        </header>

        <div className={styles.drawerBody}>
          {loading ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#999999' }}>
              Loading event tickets...
            </div>
          ) : loadError ? (
            <div className={styles.errorText}>{loadError}</div>
          ) : purchaseComplete ? (
            <EventCheckoutSuccessView
              isFree={isFree}
              guestEmail={guestEmail}
              onDownloadCalendar={handleDownloadCalendar}
              walletNotified={walletNotified}
              onAddWallet={() => setWalletNotified(true)}
            />
          ) : (
            <>
              {event?.description ? (
                <div>
                  <div className={styles.sectionHeading}>About this event</div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.88rem',
                      lineHeight: 1.5,
                      color: 'rgba(245, 239, 224, 0.8)',
                    }}
                  >
                    {event.description}
                  </p>
                </div>
              ) : null}

              {ticketTypes.length > 0 ? (
                <div>
                  <div className={styles.sectionHeading}>Select Admission Tier</div>
                  <div className={styles.tiersList}>
                    {ticketTypes.map((tier) => {
                      const isSelected = tier.id === selectedTierId;
                      return (
                        <div
                          key={tier.id}
                          className={`${styles.tierCard} ${isSelected ? styles.tierCardSelected : ''}`}
                          onClick={() => setSelectedTierId(tier.id)}
                          role="button"
                          tabIndex={0}
                        >
                          <div className={styles.tierInfo}>
                            <span className={styles.tierName}>{tier.name}</span>
                            {tier.description ? (
                              <span className={styles.tierDesc}>{tier.description}</span>
                            ) : null}
                          </div>
                          <span className={styles.tierPrice}>
                            {Number(tier.price) === 0 ? 'Free' : `$${Number(tier.price)}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className={styles.quantityRow}>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Number of Tickets</span>
                <div className={styles.stepper}>
                  <button
                    type="button"
                    className={styles.stepperBtn}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                  >
                    -
                  </button>
                  <span style={{ fontWeight: 800, minWidth: '1.5rem', textAlign: 'center' }}>
                    {quantity}
                  </span>
                  <button
                    type="button"
                    className={styles.stepperBtn}
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    disabled={quantity >= 10}
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <div className={styles.sectionHeading}>Guest Details</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <input
                    type="text"
                    className={styles.inputField}
                    placeholder="Full Name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                  />
                  <input
                    type="email"
                    className={styles.inputField}
                    placeholder="Email address (for tickets)"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              {!isFree && feeAmount > 0 ? (
                <label className={styles.feeOptIn}>
                  <Checkbox
                    checked={coverFees}
                    onChange={(e) => setCoverFees(e.target.checked)}
                    color="#f4703a"
                    aria-label="Cover processing fees"
                  />
                  <span>
                    Add <strong>${feeAmount.toFixed(2)}</strong> to cover credit card processing
                    fees so 100% of my ticket supports {event?.nonprofits?.name || 'the cause'}.
                  </span>
                </label>
              ) : null}
            </>
          )}
        </div>

        {!purchaseComplete && !loading && !loadError ? (
          <footer className={styles.drawerFooter}>
            {checkoutError ? (
              <div style={{ color: 'var(--color-semantic-danger, #ef4444)', fontSize: '0.85rem' }}>
                {checkoutError}
              </div>
            ) : null}
            <div className={styles.totalRow}>
              <span className={styles.totalLabel}>
                {isFree ? 'Total Admission' : 'Total with fees'}
              </span>
              <span className={styles.totalAmount}>
                {isFree ? 'Free' : `$${totalAmount.toFixed(2)}`}
              </span>
            </div>

            <button
              type="button"
              className={styles.payButton}
              onClick={handleCheckout}
              disabled={submitting || !guestEmail.trim()}
            >
              {submitting ? (
                'Processing...'
              ) : isFree ? (
                <>
                  Confirm Free RSVP <ArrowRight size={18} />
                </>
              ) : (
                <>
                  <CreditCard size={18} /> 1-Click Checkout (${totalAmount.toFixed(2)})
                </>
              )}
            </button>
          </footer>
        ) : null}
      </aside>
    </>
  );
}
