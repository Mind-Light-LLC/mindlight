import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '@api/client';
import { adminApi } from '@api';
import { Check, X, ShieldAlert, Loader2, Building, Mail, AlertTriangle } from 'lucide-react';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { SurfaceState } from '@components/ui/SurfaceState';

const ClaimsQueue = () => {
  const confirm = useConfirmDialog();
  const alertDialog = useAlertDialog();
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    fetchClaims();
  }, []);

  const fetchClaims = async () => {
    setLoading(true);
    try {
      const { data, error } = await api.supabase
        .from('nonprofit_claims')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setClaims(data);
      }
    } catch (err) {
      console.error('Failed to load pending claims', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (claim) => {
    const confirmed = await confirm({
      title: 'Approve claim?',
      message: `Approve ${claim.organization_name}'s claim request and change its status to approved?`,
      confirmLabel: 'Approve Claim',
      cancelLabel: 'Cancel',
      variant: 'info',
    });

    if (!confirmed) return;

    setProcessingId(claim.id);
    try {
      const { error } = await adminApi.reviewClaim({
        claimId: claim.id,
        reviewDecision: 'approved',
        reviewNotes: 'Approved from the platform-admin claims queue.',
      });
      if (error) throw error;

      setClaims((c) => c.filter((item) => item.id !== claim.id));
    } catch (error) {
      console.error('Approval failed:', error);
      alertDialog({ title: 'Approval failed', message: error.message, variant: 'error' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (claim) => {
    const confirmed = await confirm({
      title: 'Reject claim?',
      message: `Reject ${claim.organization_name}'s claim request and change its status to rejected?`,
      confirmLabel: 'Reject Claim',
      cancelLabel: 'Cancel',
      variant: 'warning',
    });

    if (!confirmed) return;

    setProcessingId(claim.id);
    try {
      const { error } = await adminApi.reviewClaim({
        claimId: claim.id,
        reviewDecision: 'rejected',
        reviewNotes: 'Rejected from the platform-admin claims queue.',
      });
      if (error) throw error;
      setClaims((c) => c.filter((item) => item.id !== claim.id));
    } catch (error) {
      console.error('Rejection failed:', error);
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return <SurfaceState state="loading" shape="body" label="Loading pending claims" />;
  }

  if (claims.length === 0) {
    return (
      <div
        style={{
          background: 'rgba(255,255,255,0.6)',
          border: '1px dashed rgba(0,0,0,0.1)',
          borderRadius: '24px',
          padding: '5rem 2rem',
          textAlign: 'center',
        }}
      >
        <ShieldAlert size={40} color="#ccc" style={{ marginBottom: '1rem' }} />
        <h3
          style={{
            fontSize: '1.2rem',
            fontWeight: '800',
            color: '#1a1a1a',
            marginBottom: '0.4rem',
          }}
        >
          Inbox Zero
        </h3>
        <p style={{ color: '#888', fontSize: '0.9rem' }}>
          There are no pending claims requiring admin review.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {claims.map((claim) => {
        const emailMatchStatus =
          claim.meta_signals?.verification?.emailMatchStatus ||
          (claim.email_domain_matches ? 'domain_match' : 'mismatch');
        const adminIntent = claim.meta_signals?.admin_intent;
        const emailMatchTone =
          emailMatchStatus === 'exact_contact'
            ? {
                label: 'Exact email match',
                color: '#059669',
                background: 'rgba(16, 185, 129, 0.12)',
              }
            : emailMatchStatus === 'domain_match'
              ? {
                  label: 'Domain match',
                  color: '#2563EB',
                  background: 'rgba(37, 99, 235, 0.12)',
                }
              : {
                  label: 'Needs review',
                  color: '#B45309',
                  background: 'rgba(217, 119, 6, 0.12)',
                };

        return (
          <motion.div
            key={claim.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: '#fff',
              border: '1px solid rgba(0,0,0,0.06)',
              borderRadius: '16px',
              padding: '1.5rem',
              boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '2rem',
            }}
          >
            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.5rem',
                }}
              >
                <div
                  style={{
                    background: 'rgba(212, 175, 55, 0.1)',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    fontWeight: '800',
                    color: '#D4AF37',
                    textTransform: 'uppercase',
                  }}
                >
                  {claim.is_new_organization ? 'New Entity' : 'Existing DB Record'}
                </div>
                <div
                  style={{
                    background: emailMatchTone.background,
                    padding: '0.2rem 0.6rem',
                    borderRadius: '999px',
                    fontSize: '0.7rem',
                    fontWeight: '800',
                    color: emailMatchTone.color,
                  }}
                >
                  {emailMatchTone.label}
                </div>
                {typeof adminIntent === 'boolean' && (
                  <div
                    style={{
                      background: adminIntent
                        ? 'rgba(17, 24, 39, 0.08)'
                        : 'rgba(107, 114, 128, 0.12)',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: '800',
                      color: adminIntent ? '#111827' : '#4B5563',
                    }}
                  >
                    {adminIntent ? 'Admin requested' : 'Team access only'}
                  </div>
                )}
                {claim.meta_signals?.generic_email && emailMatchStatus === 'mismatch' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: '#EF4444',
                      fontSize: '0.7rem',
                      fontWeight: '800',
                    }}
                  >
                    <AlertTriangle size={12} /> Unverified Domain
                  </div>
                )}
              </div>

              <h4
                style={{
                  fontSize: '1.2rem',
                  fontWeight: '800',
                  color: '#1a1a1a',
                  margin: '0 0 0.2rem 0',
                }}
              >
                {claim.organization_name}
              </h4>

              <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.75rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    color: '#666',
                    fontSize: '0.85rem',
                  }}
                >
                  <Mail size={14} />
                  <span style={{ fontWeight: '600' }}>{claim.claimant_email}</span>
                  <span style={{ opacity: 0.6 }}>({claim.claimant_name})</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    color: '#666',
                    fontSize: '0.85rem',
                  }}
                >
                  <Building size={14} />
                  EIN: {claim.ein || 'Not Provided'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={() => handleReject(claim)}
                disabled={processingId === claim.id}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#EF4444',
                  border: 'none',
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: processingId === claim.id ? 0.5 : 1,
                }}
              >
                <X size={18} strokeWidth={3} />
              </button>
              <button
                onClick={() => handleApprove(claim)}
                disabled={processingId === claim.id}
                style={{
                  background: '#0a0a0a',
                  color: '#fff',
                  border: 'none',
                  padding: '0 1.2rem',
                  height: '40px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: processingId === claim.id ? 0.5 : 1,
                }}
              >
                {processingId === claim.id ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <Check size={16} strokeWidth={3} /> APPROVE
                  </>
                )}
              </button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};

export default ClaimsQueue;
