import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  CreditCard,
  Activity,
  ChevronRight,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Info,
  ExternalLink,
} from 'lucide-react';
import { financialsApi } from '@api';

import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
/**
 * PlaidWorkflowsSetup Component
 *
 * Provides a checklist and management interface for Plaid's core workflows:
 * 1. Auth (Account & Routing)
 * 2. Balance (Real-time checks)
 * 3. Signal (Risk Scoring)
 */
const PlaidWorkflowsSetup = ({ nonprofitId, connections }) => {
  const [loading, setLoading] = useState(false);
  const [workflowStatus, setWorkflowStatus] = useState({
    auth: { status: 'pending', data: null },
    balance: { status: 'pending', data: null },
    signal: { status: 'pending', data: null },
  });
  const [error, setError] = useState(null);

  const isConnected = connections && connections.length > 0;

  // Initialize status from local storage or connections
  useEffect(() => {
    if (isConnected) {
      setWorkflowStatus((prev) => ({
        ...prev,
        balance: { status: 'complete', data: null }, // Link includes transactions/balance by default
      }));
    }
  }, [isConnected]);

  const runAuthWorkflow = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error: fnError } = await financialsApi.plaidGetAuth({ nonprofitId });

      if (fnError) throw fnError;

      setWorkflowStatus((prev) => ({
        ...prev,
        auth: { status: 'complete', data: data.auth },
      }));
    } catch (err) {
      console.error('Auth workflow error:', err);
      setError('Failed to setup Auth workflow. Ensure you re-linked your bank with Auth enabled.');
    } finally {
      setLoading(false);
    }
  };

  const runBalanceWorkflow = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error: fnError } = await financialsApi.plaidGetAccounts({ nonprofitId });

      if (fnError) throw fnError;

      setWorkflowStatus((prev) => ({
        ...prev,
        balance: { status: 'complete', data: data.accounts },
      }));
    } catch {
      setError('Failed to refresh real-time balance.');
    } finally {
      setLoading(false);
    }
  };

  const runSignalWorkflow = async () => {
    try {
      setLoading(true);
      setError(null);
      // For setup, we'll evaluate a mock transaction of $1 to verify the endpoint
      const { data, error: fnError } = await financialsApi.plaidEvaluateSignal({
        nonprofitId,
        accountId:
          workflowStatus.auth.data?.[0]?.account_id || workflowStatus.balance.data?.[0]?.id,
        amount: 1.0,
      });

      if (fnError) throw fnError;

      setWorkflowStatus((prev) => ({
        ...prev,
        signal: { status: 'complete', data: data.score },
      }));
    } catch {
      setError('Failed to evaluate Signal risk. Signal might not be enabled for this account.');
    } finally {
      setLoading(false);
    }
  };

  const workflows = [
    {
      id: 'auth',
      name: 'Auth Core Workflow',
      desc: 'Automatic verification of account and routing numbers for ACH payments.',
      icon: CreditCard,
      color: '#22c55e',
      action: runAuthWorkflow,
      status: workflowStatus.auth.status,
    },
    {
      id: 'balance',
      name: 'Balance Core Workflow',
      desc: 'Real-time balance checks to prevent non-sufficient funds (NSF) returns.',
      icon: Activity,
      color: '#22c55e',
      action: runBalanceWorkflow,
      status: workflowStatus.balance.status,
    },
    {
      id: 'signal',
      name: 'Signal Transaction Scores',
      desc: 'Predictive risk scoring for ACH transactions to reduce fraud and returns.',
      icon: ShieldCheck,
      color: '#22c55e',
      action: runSignalWorkflow,
      status: workflowStatus.signal.status,
    },
  ];

  if (!isConnected) {
    return (
      <div
        style={{
          padding: '2rem',
          textAlign: 'center',
          background: 'rgba(34, 197, 94, 0.05)',
          borderRadius: '16px',
          border: '1px dashed #22c55e',
        }}
      >
        <Info size={32} color="#22c55e" style={{ marginBottom: '1rem' }} />
        <h4 style={{ fontWeight: '800', marginBottom: '0.5rem' }}>Bank Connection Required</h4>
        <p style={{ color: 'var(--ml-color-text-muted, #666)', fontSize: '0.9rem' }}>
          Connect a bank account via Plaid to begin setting up core financial workflows.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '0.5rem',
        }}
      >
        <h3 style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0 }}>Core Workflows</h3>
        <span style={{ fontSize: '0.75rem', color: 'var(--ml-color-text-muted, #888)' }}>
          {workflows.filter((w) => w.status === 'complete').length} of {workflows.length} active
        </span>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            padding: '0.75rem 1rem',
            background: 'rgba(231, 76, 60, 0.1)',
            border: '1px solid rgba(231, 76, 60, 0.3)',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.5rem',
          }}
        >
          <AlertTriangle size={18} color="var(--ml-color-danger, #E74C3C)" />
          <span style={{ fontSize: '0.85rem', color: 'var(--ml-color-danger, #c0392b)' }}>
            {error}
          </span>
        </motion.div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {workflows.map((wf) => (
          <motion.div
            key={wf.id}
            whileHover={{ x: 4 }}
            style={{
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              border: '1px solid rgba(0,0,0,0.06)',
              borderRadius: '16px',
              padding: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '1.25rem',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Status bar */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '4px',
                height: '100%',
                background:
                  wf.status === 'complete'
                    ? FINANCIAL_TAB_ACCENT
                    : FINANCIAL_NEUTRAL_SURFACE.background,
              }}
            />

            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: `${wf.color}15`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <wf.icon size={24} color={wf.color} />
            </div>

            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.25rem',
                }}
              >
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700' }}>{wf.name}</h4>
                {wf.status === 'complete' && <CheckCircle2 size={16} color="#22c55e" />}
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.85rem',
                  color: 'var(--ml-color-text-muted, #666)',
                  lineHeight: '1.4',
                }}
              >
                {wf.desc}
              </p>
            </div>

            <button
              onClick={wf.action}
              disabled={loading || wf.status === 'complete'}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '10px',
                border:
                  wf.status === 'complete'
                    ? '1px solid #22c55e'
                    : '1px solid var(--ml-color-border-subtle, #eee)',
                background:
                  wf.status === 'complete'
                    ? FINANCIAL_NEUTRAL_SURFACE.background
                    : FINANCIAL_NEUTRAL_SURFACE.background,
                color: wf.status === 'complete' ? '#22c55e' : 'var(--ml-color-text-primary, #333)',
                fontSize: '0.75rem',
                fontWeight: '700',
                cursor: loading || wf.status === 'complete' ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s',
              }}
            >
              {loading ? (
                <Loader2 size={14} className="spin" />
              ) : wf.status === 'complete' ? (
                <>Verified</>
              ) : (
                <>
                  Setup Workflow <ChevronRight size={14} />
                </>
              )}
            </button>
          </motion.div>
        ))}
      </div>

      <div
        style={{
          marginTop: '1rem',
          padding: '1rem',
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          borderRadius: '12px',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <ShieldCheck size={20} color="#22c55e" />
          <div style={{ fontSize: '0.8rem' }}>
            <strong>Enterprise Security</strong>
            <div style={{ opacity: 0.6, fontSize: '0.7rem' }}>Bank-grade encryption active</div>
          </div>
        </div>
        <button
          onClick={() => window.open('https://plaid.com/docs/auth/', '_blank')}
          style={{
            background: 'none',
            border: 'none',
            color: '#22c55e',
            fontSize: '0.7rem',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
          }}
        >
          View Plaid Docs <ExternalLink size={10} />
        </button>
      </div>
    </div>
  );
};

export default PlaidWorkflowsSetup;
