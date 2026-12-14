import React from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'framer-motion';
import {
  Heart,
  Ticket,
  Calendar,
  CreditCard,
  ChevronRight,
  FileText,
  Plus,
  ExternalLink,
} from 'lucide-react';
import { financialsApi } from '@api';

/**
 * DonorBillingView — Personal giving history, payment methods, tax docs
 */
const DonorBillingView = ({ data, user: _user, onRefresh: _onRefresh }) => {
  const navigate = useNavigate();
  const { donations, tickets, rsvps, paymentMethods } = data;

  const combinedHistory = [
    ...donations.map((d) => ({
      ...d,
      type: 'donation',
      date: d.created_at,
      amount: d.amount,
      title: d.nonprofits?.name || 'Donation',
      icon: Heart,
      color: '#22C55E',
    })),
    ...tickets.map((t) => ({
      ...t,
      type: 'ticket',
      date: t.createdAt,
      amount: t.grossAmount || 0,
      title: t.event?.title || 'Event Ticket',
      icon: Ticket,
      color: '#D4AF37',
    })),
    ...rsvps.map((r) => ({
      ...r,
      type: 'rsvp',
      date: r.created_at,
      amount: 0,
      title: r.nonprofit_events?.title || 'Event RSVP',
      icon: Calendar,
      color: '#3B82F6',
    })),
  ].sort((a, b) => Number(new Date(b.date)) - Number(new Date(a.date)));

  const totalGiving = donations.reduce((sum, d) => sum + (d.amount || 0), 0);

  const handleConnectCard = async () => {
    try {
      const { data, error } = await financialsApi.createDonorSetupSession({
        successUrl: `${window.location.origin}/billing?setup=success&context=donor`,
        cancelUrl: `${window.location.origin}/billing?setup=canceled&context=donor`,
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch {
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: { message: 'Could not start payment setup. Please try again.', type: 'error' },
        }),
      );
    }
  };

  const handleManageBilling = async () => {
    try {
      const { data, error } = await financialsApi.createDonorPortalSession({
        returnUrl: window.location.href,
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch {
      window.dispatchEvent(
        new CustomEvent('show-toast', {
          detail: { message: 'Billing portal unavailable right now.', type: 'error' },
        }),
      );
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
        <StatCard label="Total Given" value={`$${totalGiving.toLocaleString()}`} color="#22C55E" />
        <StatCard label="Donations" value={donations.length} color="#D4AF37" />
        <StatCard label="Events" value={tickets.length + rsvps.length} color="#3B82F6" />
      </div>

      {/* Two Column: Payment + History */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '1.5rem' }}>
        {/* Payment Methods */}
        <Card>
          <CardHeader
            title="Payment Methods"
            action={
              <button onClick={handleConnectCard} style={s.goldBtn}>
                <Plus size={14} /> Add Card
              </button>
            }
          />

          {paymentMethods.length === 0 ? (
            <EmptyState icon={CreditCard} message="No payment methods on file" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {paymentMethods.map((pm) => (
                <motion.div key={pm.id} whileHover={{ y: -2 }} style={s.cardItem}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={s.brandBadge}>{pm.brand?.toUpperCase()}</div>
                    <div>
                      <div
                        style={{
                          fontWeight: '700',
                          fontSize: '0.9rem',
                          color: '#1a1a1a',
                          letterSpacing: '1px',
                        }}
                      >
                        •••• {pm.last4}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#999', marginTop: '0.15rem' }}>
                        Expires {pm.expMonth}/{pm.expYear}
                        {pm.isDefault && (
                          <span style={{ color: '#22C55E', marginLeft: '0.5rem' }}>Primary</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button onClick={handleManageBilling} style={s.manageBtn}>
                    Manage
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </Card>

        {/* Activity History */}
        <Card>
          <CardHeader
            title="Giving History"
            action={
              tickets.length > 0 ? (
                <button onClick={() => navigate('/tickets')} style={s.outlineBtn}>
                  Ticket Wallet <ChevronRight size={12} />
                </button>
              ) : null
            }
          />
          {combinedHistory.length === 0 ? (
            <EmptyState icon={Heart} message="No activity yet — your giving journey starts here" />
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                maxHeight: '400px',
                overflowY: 'auto',
              }}
            >
              {combinedHistory.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    style={s.historyItem}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div
                        style={{
                          ...s.iconCircle,
                          background: `${item.color}12`,
                          color: item.color,
                        }}
                      >
                        <Icon size={14} />
                      </div>
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '0.85rem', color: '#1a1a1a' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#999', marginTop: '0.15rem' }}>
                          {new Date(item.date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {' · '}
                          {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div
                        style={{
                          fontWeight: '800',
                          fontSize: '0.9rem',
                          color: item.amount > 0 ? '#22C55E' : '#999',
                        }}
                      >
                        {item.amount > 0 ? `$${item.amount}` : 'Free'}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Tax Documents Link */}
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ ...s.iconCircle, background: 'rgba(239,68,68,0.08)', color: '#EF4444' }}>
              <FileText size={16} />
            </div>
            <div>
              <div style={{ fontWeight: '700', fontSize: '0.9rem', color: '#1a1a1a' }}>
                Tax Documents
              </div>
              <div style={{ fontSize: '0.75rem', color: '#888' }}>
                Download your annual giving summaries & receipts
              </div>
            </div>
          </div>
          <button onClick={() => (window.location.href = '/tax-documents')} style={s.outlineBtn}>
            View Documents <ExternalLink size={12} />
          </button>
        </div>
      </Card>
    </div>
  );
};

// Shared sub-components
interface CardProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
}

const Card = ({ children, style }: CardProps) => (
  <div
    style={{
      background: '#fff',
      border: '1px solid rgba(0,0,0,0.06)',
      borderRadius: '20px',
      padding: '1.5rem',
      ...style,
    }}
  >
    {children}
  </div>
);

const CardHeader = ({ title, action }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: '1.25rem',
    }}
  >
    <h3 style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1a1a1a', margin: 0 }}>{title}</h3>
    {action}
  </div>
);

const EmptyState = ({ icon: Icon, message }) => (
  <div
    style={{
      padding: '2.5rem 1rem',
      textAlign: 'center',
      background: 'rgba(0,0,0,0.015)',
      borderRadius: '14px',
      border: '1px dashed rgba(0,0,0,0.08)',
    }}
  >
    <Icon size={28} color="rgba(0,0,0,0.12)" style={{ marginBottom: '0.75rem' }} />
    <div style={{ fontSize: '0.8rem', color: '#888', fontWeight: '500' }}>{message}</div>
  </div>
);

const StatCard = ({ label, value, color }) => (
  <motion.div
    whileHover={{ y: -3, boxShadow: '0 8px 24px rgba(0,0,0,0.08)' }}
    style={{
      background: '#fff',
      border: '1px solid rgba(0,0,0,0.06)',
      borderRadius: '16px',
      padding: '1.25rem 1.5rem',
      transition: 'all 0.3s ease',
    }}
  >
    <div
      style={{
        fontSize: '0.65rem',
        color: '#999',
        fontWeight: '700',
        letterSpacing: '0.5px',
        textTransform: 'uppercase',
      }}
    >
      {label}
    </div>
    <div style={{ fontSize: '1.5rem', fontWeight: '900', color, marginTop: '0.4rem' }}>{value}</div>
  </motion.div>
);

const s = {
  goldBtn: {
    background: 'linear-gradient(135deg, #D4AF37, #B8962E)',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '0.4rem 0.8rem',
    fontSize: '0.7rem',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '0.3rem',
    fontFamily: '"Manrope", sans-serif',
  },
  cardItem: {
    padding: '1rem 1.25rem',
    background: 'rgba(0,0,0,0.02)',
    borderRadius: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    border: '1px solid rgba(0,0,0,0.04)',
    transition: 'all 0.2s ease',
  },
  brandBadge: {
    padding: '0.3rem 0.6rem',
    background: 'linear-gradient(135deg, #1a1a1a, #333)',
    color: '#D4AF37',
    borderRadius: '6px',
    fontSize: '0.55rem',
    fontWeight: '800',
    letterSpacing: '0.5px',
  },
  manageBtn: {
    background: 'none',
    border: '1px solid rgba(0,0,0,0.1)',
    color: '#888',
    padding: '0.35rem 0.8rem',
    borderRadius: '8px',
    fontSize: '0.7rem',
    fontWeight: '700',
    cursor: 'pointer',
    fontFamily: '"Manrope", sans-serif',
  },
  historyItem: {
    padding: '0.85rem 1rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: '12px',
    transition: 'background 0.15s ease',
    cursor: 'default',
  },
  iconCircle: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtn: {
    background: 'none',
    border: '1px solid rgba(0,0,0,0.1)',
    color: '#1a1a1a',
    padding: '0.5rem 1rem',
    borderRadius: '10px',
    fontSize: '0.75rem',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    fontFamily: '"Manrope", sans-serif',
  },
};

export default DonorBillingView;
