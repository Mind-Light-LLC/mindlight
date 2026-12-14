import React from 'react';
import { motion } from 'framer-motion';

export interface StaffEmailEntrySectionProps {
  email: string;
  setEmail: (v: string) => void;
  loading: boolean;
  /** Shown above the submit button (validation or Supabase errors). */
  errorMessage: string;
  onSubmit: (e: React.FormEvent) => void;
}

/**
 * Staff portal: single email field + “Send sign-in code” (no password).
 */
const StaffEmailEntrySection = ({
  email,
  setEmail,
  loading,
  errorMessage,
  onSubmit,
}: StaffEmailEntrySectionProps) => {
  return (
    <motion.div
      key="staff_email"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <form onSubmit={onSubmit}>
        <div style={{ marginBottom: '1rem' }}>
          <label
            style={{
              display: 'block',
              color: '#3e3e3c',
              fontSize: '12px',
              marginBottom: '8px',
              fontWeight: '400',
            }}
          >
            Email address
          </label>
          <input
            type="email"
            name="ml_staff_email"
            id="ml_staff_email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@mindlight.studio"
            disabled={loading}
            style={{
              width: '100%',
              padding: '10px 12px',
              background: '#fff',
              border: '1px solid #dddbda',
              borderRadius: '4px',
              color: '#181818',
              fontSize: '14px',
              outline: 'none',
              transition: 'border 0.15s ease, box-shadow 0.15s ease',
              boxSizing: 'border-box',
            }}
            onFocus={(e) => {
              e.currentTarget.style.border = '1px solid #D4AF37';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(212, 175, 55, 0.1)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.border = '1px solid #dddbda';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>

        {errorMessage ? (
          <p
            role="alert"
            style={{
              color: '#c0392b',
              fontSize: '13px',
              margin: '0 0 0.75rem',
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%',
            padding: '12px',
            background: loading ? '#e8dcc4' : '#D4AF37',
            color: '#111',
            border: 'none',
            borderRadius: '6px',
            fontWeight: '800',
            fontSize: '14px',
            cursor: loading ? 'default' : 'pointer',
            transition: 'background 0.2s',
          }}
        >
          {loading ? 'Sending code…' : 'Send sign-in code'}
        </button>
      </form>
    </motion.div>
  );
};

export default StaffEmailEntrySection;
