import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { CalendarDays, ChevronRight, MapPin, Ticket } from 'lucide-react';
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

const WalletOrderCard = ({ order, onOpen }) => (
  <TicketPanel
    style={{
      padding: 0,
      overflow: 'hidden',
      cursor: 'pointer',
    }}
  >
    <button
      onClick={onOpen}
      style={{
        width: '100%',
        display: 'grid',
        gridTemplateColumns: '220px 1fr',
        background: 'transparent',
        border: 'none',
        color: 'inherit',
        padding: 0,
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          minHeight: '100%',
          backgroundImage: `linear-gradient(180deg, rgba(6,6,8,0.1), rgba(6,6,8,0.76)), url(${order.event?.image_url || 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200'})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          padding: '1.2rem',
          display: 'flex',
          alignItems: 'flex-end',
        }}
      >
        <StatusPill tone="gold">
          {order.quantity} seat{order.quantity > 1 ? 's' : ''}
        </StatusPill>
      </div>

      <div style={{ padding: '1.35rem', display: 'grid', gap: '1rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
          }}
        >
          <div>
            <div
              style={{
                color: ticketingTheme.gold,
                fontSize: '0.72rem',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                marginBottom: '0.45rem',
              }}
            >
              Ticket Wallet
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
              {order.event?.title || 'Event ticket'}
            </div>
            <div
              style={{
                display: 'grid',
                gap: '0.4rem',
                marginTop: '0.65rem',
                color: ticketingTheme.muted,
              }}
            >
              <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                <CalendarDays size={15} color={ticketingTheme.gold} />
                {formatEventDateTime(order.event?.event_date)}
              </div>
              {order.event?.location ? (
                <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                  <MapPin size={15} color={ticketingTheme.gold} />
                  {order.event.location}
                </div>
              ) : null}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <StatusPill tone={order.paymentStatus === 'completed' ? 'success' : 'warning'}>
              {order.paymentStatus}
            </StatusPill>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.8rem',
          }}
        >
          <TicketMetric label="Buyer Paid" value={formatCurrency(order.grossAmount)} />
          <TicketMetric
            label="Nonprofit Payout"
            value={formatCurrency(order.sellerPayoutAmount)}
            accent={ticketingTheme.success}
          />
          <TicketMetric label="Mind Light Fee" value={formatCurrency(order.platformFeeAmount)} />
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
          <div style={{ color: ticketingTheme.muted, fontSize: '0.9rem' }}>
            {order.tickets.length} QR ticket{order.tickets.length > 1 ? 's' : ''} ready in your
            order view.
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: ticketingTheme.text,
              fontWeight: 700,
            }}
          >
            View tickets
            <ChevronRight size={16} />
          </div>
        </div>
      </div>
    </button>
  </TicketPanel>
);

const TicketWalletPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!user?.id) return;

      setLoading(true);
      const { data, error: apiError } = await eventsApi.listBuyerTicketOrders(user.id);

      if (!mounted) return;

      setOrders(data || []);
      setError(apiError?.message || null);
      setLoading(false);
    };

    load();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const grossVolume = orders.reduce((sum, order) => sum + (order.grossAmount || 0), 0);
  const totalSeats = orders.reduce((sum, order) => sum + (order.tickets?.length || 0), 0);

  return (
    <TicketingShell
      eyebrow="Buyer Wallet"
      title="Your event tickets"
      subtitle="Every purchase lives here with its own QR access, clear payout math, and seat-by-seat order detail."
      onBack={() => navigate(-1)}
      actions={
        <TicketButton variant="secondary" onClick={() => navigate('/billing')}>
          <Ticket size={16} />
          Open billing
        </TicketButton>
      }
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1rem',
        }}
      >
        <TicketMetric label="Orders" value={orders.length} />
        <TicketMetric label="Seats" value={totalSeats} />
        <TicketMetric label="Buyer Volume" value={formatCurrency(grossVolume)} />
      </div>

      {error ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.danger, fontWeight: 700 }}>{error}</div>
        </TicketPanel>
      ) : null}

      {loading ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.muted }}>Loading your ticket wallet...</div>
        </TicketPanel>
      ) : null}

      {!loading && !orders.length ? (
        <TicketPanel>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>No paid event tickets yet</div>
            <div style={{ color: ticketingTheme.muted, maxWidth: '620px', lineHeight: 1.7 }}>
              Once you buy a seat on Mind Light, your ticket order will appear here with its QR
              code, order detail, and nonprofit payout breakdown.
            </div>
            <div>
              <TicketButton onClick={() => navigate('/map')}>Browse events</TicketButton>
            </div>
          </div>
        </TicketPanel>
      ) : null}

      <div style={{ display: 'grid', gap: '1rem' }}>
        {orders.map((order) => (
          <WalletOrderCard
            key={order.id}
            order={order}
            onOpen={() => navigate(`/tickets/${order.id}`)}
          />
        ))}
      </div>
    </TicketingShell>
  );
};

export default TicketWalletPage;
