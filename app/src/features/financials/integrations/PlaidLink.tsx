import React, { useState, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link2, Building2, CheckCircle, AlertCircle, Loader2, X } from 'lucide-react';
import { usePlaidLink } from 'react-plaid-link';
import { financialsApi } from '@api';

const PlaidLink = ({ nonprofitId, onSuccess, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [linkToken, setLinkToken] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [connectedInstitution, setConnectedInstitution] = useState(null);

  // Fetch link token on mount
  useEffect(() => {
    const fetchLinkToken = async () => {
      try {
        setLoading(true);
        setError(null);
        const { data, error: fnError } = await financialsApi.plaidCreateLinkToken({ nonprofitId });

        if (fnError) throw fnError;
        if (!data?.linkToken) throw new Error('No link token received from server');

        setLinkToken(data.linkToken);
      } catch (err) {
        console.error('[PlaidLink] Token initialization error:', err);
        const errorMessage =
          err.message ||
          (err.error ? `${err.error}: ${err.message}` : 'Failed to initialize bank connection');
        setError(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    if (nonprofitId) {
      fetchLinkToken();
    }
  }, [nonprofitId]);

  // Handle Plaid Link success
  const handlePlaidSuccess = useCallback(
    async (publicToken, metadata) => {
      try {
        setConnecting(true);
        setError(null);

        const { data, error: exchangeError } = await financialsApi.plaidExchangeToken({
          nonprofitId,
          publicToken,
          institutionId: metadata?.institution?.institution_id,
          institutionName: metadata?.institution?.name,
        });

        if (exchangeError) throw exchangeError;

        setSuccess(true);
        setConnectedInstitution(metadata?.institution?.name || 'Bank');

        if (onSuccess) onSuccess(data);

        setTimeout(() => {
          if (onClose) onClose();
        }, 2000);
      } catch (err) {
        console.error('[PlaidLink] Token exchange error:', err);
        setError(err.message || 'Failed to connect bank account');
      } finally {
        setConnecting(false);
      }
    },
    [nonprofitId, onSuccess, onClose],
  );

  // SDK Hook configuration
  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: handlePlaidSuccess,
    onExit: (err, _metadata) => {
      if (err) {
        setError(err.display_message || 'The connection process was interrupted.');
      }
    },
  });

  // Open Plaid Link
  const openPlaidLink = useCallback(() => {
    if (ready) {
      open();
    } else if (!linkToken) {
      setError('The connection is still initializing. Please wait a moment.');
    }
  }, [ready, open, linkToken]);

  if (success) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        style={{
          background: 'var(--ml-color-surface-card, #fff)',
          borderRadius: '20px',
          padding: '2rem',
          textAlign: 'center',
          maxWidth: '400px',
          margin: '0 auto',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'color-mix(in srgb, var(--ml-color-success, #22C55E) 10%, transparent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.5rem',
          }}
        >
          <CheckCircle size={32} color="var(--ml-color-success, #22C55E)" />
        </div>
        <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.5rem' }}>
          Bank Connected!
        </h3>
        <p style={{ color: 'var(--ml-color-text-muted, #666)', marginBottom: 0 }}>
          {connectedInstitution} has been linked successfully.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '20px',
        padding: '2rem',
        maxWidth: '500px',
        margin: '0 auto',
        position: 'relative',
      }}
    >
      {onClose && (
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--ml-color-text-muted, #888)',
          }}
        >
          <X size={20} />
        </button>
      )}

      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '16px',
            background:
              'linear-gradient(135deg, var(--ml-color-accent-gold, #D4AF37), var(--ml-color-accent-gold, #B8962E))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1rem',
          }}
        >
          {/* Sits on the gold gradient above, not on the page ground, so this
              one stays a literal: it is ink ON an accent fill. */}
          <Building2 size={28} color="var(--ml-color-accent-gold-ink, #fff)" />
        </div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '0.5rem' }}>
          Connect Your Bank
        </h2>
        <p style={{ color: 'var(--ml-color-text-muted, #666)', fontSize: '0.9rem' }}>
          Securely link your bank accounts for real-time balance tracking
        </p>
      </div>

      {/* Security note */}
      <div
        style={{
          background: 'color-mix(in srgb, var(--ml-color-info, #3498DB) 5%, transparent)',
          border: '1px solid color-mix(in srgb, var(--ml-color-info, #3498DB) 20%, transparent)',
          borderRadius: '12px',
          padding: '1rem',
          marginBottom: '1.5rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem',
        }}
      >
        <Link2
          size={20}
          color="var(--ml-color-info, #3498DB)"
          style={{ flexShrink: 0, marginTop: '2px' }}
        />
        <div
          style={{
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #666)',
            lineHeight: '1.5',
          }}
        >
          <strong style={{ color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
            Powered by Plaid
          </strong>
          <br />
          Your credentials are never stored. Plaid uses bank-level encryption and is trusted by
          millions of users.
        </div>
      </div>

      {error && (
        <div
          style={{
            background: 'color-mix(in srgb, var(--ml-color-danger, #EF4444) 10%, transparent)',
            border:
              '1px solid color-mix(in srgb, var(--ml-color-danger, #EF4444) 30%, transparent)',
            borderRadius: '12px',
            padding: '1rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <AlertCircle size={20} color="var(--ml-color-danger, #EF4444)" />
          <span style={{ color: 'var(--ml-color-danger, #DC2626)', fontSize: '0.9rem' }}>
            {error}
          </span>
        </div>
      )}

      <button
        onClick={openPlaidLink}
        disabled={loading || connecting || !linkToken}
        style={{
          width: '100%',
          padding: '1rem',
          background:
            loading || connecting
              ? 'var(--ml-color-surface-muted, #ccc)'
              : 'var(--ml-color-accent-gold, #D4AF37)',
          // Tracks the gold FILL, not the page ground. Near-black happens to be
          // right on the evening gold and wrong on the morning bronze, which is
          // what this token exists to get right in both.
          color: 'var(--ml-color-accent-gold-ink, #000)',
          border: 'none',
          borderRadius: '12px',
          fontSize: '1rem',
          fontWeight: '700',
          cursor: loading || connecting ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.5rem',
        }}
      >
        {loading ? (
          <>
            <Loader2 size={20} className="spin" /> Initializing...
          </>
        ) : connecting ? (
          <>
            <Loader2 size={20} className="spin" /> Connecting...
          </>
        ) : (
          <>
            <Link2 size={20} /> Connect Bank Account
          </>
        )}
      </button>

      <p
        style={{
          textAlign: 'center',
          fontSize: '0.75rem',
          color: 'var(--ml-color-text-muted, #888)',
          marginTop: '1rem',
        }}
      >
        By connecting, you agree to Plaid&apos;s privacy policy
      </p>
    </motion.div>
  );
};

export default PlaidLink;
