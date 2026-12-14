import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { CalendarDays, MapPin, Wallet, Mail, Ticket } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { eventsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import {
  TicketButton,
  TicketMetric,
  TicketPanel,
  TicketingShell,
  StatusPill,
  formatCurrency,
  formatEventDateTime,
  ticketingTheme,
} from './TicketingShell';

const statusTone = {
  completed: 'success',
  pending: 'warning',
  processing: 'warning',
  refunded: 'danger',
  failed: 'danger',
  cancelled: 'danger',
};

const checkInTone = {
  checked_in: 'success',
  not_checked_in: 'default',
  no_show: 'warning',
};

const TicketSeatCard = ({ seat }) => {
  const canOpenWallet = Boolean(seat.walletPassUrl);

  return (
    <TicketPanel
      style={{
        padding: 0,
        overflow: 'hidden',
        border: `1px solid ${ticketingTheme.border}`,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 280px) 1fr',
          gap: '1px',
          background: ticketingTheme.borderSoft,
        }}
      >
        <div
          style={{
            background: 'linear-gradient(180deg, rgba(214, 184, 96, 0.12), rgba(7,7,9,0.92))',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            minHeight: '100%',
          }}
        >
          <div
            style={{
              padding: '1rem',
              background: '#fff',
              borderRadius: '24px',
              boxShadow: '0 22px 60px rgba(0,0,0,0.28)',
            }}
          >
            <QRCodeSVG value={seat.qrValue} size={168} />
          </div>
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                color: ticketingTheme.muted,
                fontSize: '0.72rem',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                marginBottom: '0.35rem',
              }}
            >
              Ticket Code
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 800 }}>{seat.ticketCode}</div>
          </div>
        </div>

        <div
          style={{
            background: 'rgba(10,10,12,0.96)',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div
                style={{
                  color: ticketingTheme.gold,
                  textTransform: 'uppercase',
                  letterSpacing: '0.12em',
                  fontSize: '0.7rem',
                  marginBottom: '0.45rem',
                }}
              >
                Seat {seat.seatIndex}
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                {seat.attendeeName || 'Guest seat'}
              </div>
              <div style={{ color: ticketingTheme.muted, marginTop: '0.3rem' }}>
                {seat.attendeeEmail || 'Email not available'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <StatusPill tone={statusTone[seat.paymentStatus] || 'default'}>
                {seat.paymentStatus.replace('_', ' ')}
              </StatusPill>
              <StatusPill tone={checkInTone[seat.checkInStatus] || 'default'}>
                {seat.checkInStatus === 'checked_in' ? 'Checked in' : 'Not checked in'}
              </StatusPill>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '0.85rem',
            }}
          >
            <TicketMetric label="Face Value" value={formatCurrency(seat.totalCharged)} />
            <TicketMetric label="Wallet" value={canOpenWallet ? 'Ready' : 'Unavailable'} />
            <TicketMetric label="Access" value="QR admission" />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ color: ticketingTheme.muted, fontSize: '0.9rem', lineHeight: 1.6 }}>
              Present this QR code at the door. Apple Wallet passes will appear here once the pass
              signing certificates are connected for your organization.
            </div>
            <TicketButton
              onClick={() => canOpenWallet && window.open(seat.walletPassUrl, '_blank')}
              disabled={!canOpenWallet}
              variant={canOpenWallet ? 'primary' : 'secondary'}
            >
              <Wallet size={16} />
              {canOpenWallet ? 'Add to Apple Wallet' : 'Apple Wallet Unavailable'}
            </TicketButton>
          </div>
        </div>
      </div>
    </TicketPanel>
  );
};

const TicketOrderPage = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!user?.id || !orderId) return;

      setLoading(true);
      const { data, error: apiError } = await eventsApi.getBuyerTicketOrder(orderId, user.id);

      if (!mounted) return;

      if (apiError || !data) {
        setError(apiError?.message || 'Ticket order could not be loaded');
        setLoading(false);
        return;
      }

      setOrder(data);
      setError(null);
      setLoading(false);
    };

    load();

    return () => {
      mounted = false;
    };
  }, [orderId, user?.id]);

  return (
    <TicketingShell
      eyebrow="Ticket Order"
      title={loading ? 'Loading your tickets' : order?.event?.title || 'Ticket order'}
      subtitle={
        loading
          ? 'Preparing your seat details, QR access, and payout breakdown.'
          : 'Every seat has its own QR ticket. Buyers pay face value, while the nonprofit payout reflects Stripe processing plus Mind Light’s 2.5% ticketing fee.'
      }
      onBack={() => navigate(-1)}
      actions={
        order ? (
          <TicketButton variant="secondary" onClick={() => navigate('/tickets')}>
            <Ticket size={16} />
            Back to wallet
          </TicketButton>
        ) : null
      }
    >
      {error ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.danger, fontWeight: 700 }}>{error}</div>
        </TicketPanel>
      ) : null}

      {order ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <TicketPanel>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 0.8fr',
                gap: '1.25rem',
              }}
            >
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <StatusPill tone={statusTone[order.paymentStatus] || 'default'}>
                    {order.paymentStatus}
                  </StatusPill>
                  <StatusPill tone="gold">
                    {order.quantity} seat{order.quantity > 1 ? 's' : ''}
                  </StatusPill>
                </div>
                <div style={{ display: 'grid', gap: '0.55rem', color: ticketingTheme.muted }}>
                  <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center' }}>
                    <CalendarDays size={16} color={ticketingTheme.gold} />
                    {formatEventDateTime(order.event?.event_date)}
                  </div>
                  {order.event?.location ? (
                    <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center' }}>
                      <MapPin size={16} color={ticketingTheme.gold} />
                      {order.event.location}
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center' }}>
                    <Mail size={16} color={ticketingTheme.gold} />
                    {order.buyerEmail || 'Email unavailable'}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gap: '0.75rem',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                }}
              >
                <TicketMetric label="Buyer Paid" value={formatCurrency(order.grossAmount)} />
                <TicketMetric
                  label="Mind Light Fee"
                  value={formatCurrency(order.platformFeeAmount)}
                />
                <TicketMetric label="Stripe Fee" value={formatCurrency(order.stripeFeeAmount)} />
                <TicketMetric
                  label="Nonprofit Payout"
                  value={formatCurrency(order.sellerPayoutAmount)}
                  accent={ticketingTheme.success}
                />
              </div>
            </div>
          </TicketPanel>

          {order.tickets.map((seat) => (
            <TicketSeatCard key={seat.id} seat={seat} />
          ))}
        </div>
      ) : loading ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.muted }}>Loading ticket order...</div>
        </TicketPanel>
      ) : null}
    </TicketingShell>
  );
};

export default TicketOrderPage;
