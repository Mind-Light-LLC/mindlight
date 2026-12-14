import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';

const MfaVerificationSection = ({
  otpCode,
  otpRefs,
  handleOtpChange,
  handleOtpKeyDown,
  handleVerifyMfa,
  loading,
  handleCancel,
}) => {
  return (
    <motion.div
      key="mfa_verification"
      style={{ textAlign: 'center' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div
        style={{
          width: '40px',
          height: '40px',
          background: '#D4AF37',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1rem',
        }}
      >
        <ShieldCheck color="#000" size={18} />
      </div>
      <h2
        style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.5rem', color: '#080707' }}
      >
        Two-Factor Authentication
      </h2>
      <p style={{ fontSize: '12px', color: '#3e3e3c', marginBottom: '1.5rem', lineHeight: '1.5' }}>
        Please enter the 6-digit code from
        <br />
        your authenticator app (e.g., Google Authenticator).
      </p>

      <div
        style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center', marginBottom: '1.5rem' }}
      >
        {otpCode.map((digit, i) => (
          <input
            key={i}
            ref={(el) => (otpRefs.current[i] = el)}
            type="text"
            maxLength={1}
            value={digit}
            onChange={(e) => handleOtpChange(i, e.target.value)}
            onKeyDown={(e) => handleOtpKeyDown(i, e)}
            style={{
              width: '38px',
              height: '48px',
              border: `1px solid ${digit ? '#D4AF37' : '#dddbda'}`,
              borderRadius: '4px',
              textAlign: 'center',
              fontSize: '18px',
              fontWeight: '700',
              outline: 'none',
              color: '#080707',
            }}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={handleVerifyMfa}
        disabled={loading}
        style={{
          width: '100%',
          padding: '12px',
          background: '#D4AF37',
          border: 'none',
          borderRadius: '4px',
          color: '#000',
          fontWeight: '800',
          fontSize: '14px',
          cursor: loading ? 'wait' : 'pointer',
          opacity: loading ? 0.7 : 1,
          marginBottom: '10px',
        }}
      >
        {loading ? 'Verifying...' : 'Verify Code'}
      </button>
      <button
        onClick={handleCancel}
        style={{
          background: 'none',
          border: 'none',
          color: '#706e6b',
          fontSize: '12px',
          cursor: 'pointer',
          fontWeight: '700',
          textDecoration: 'underline',
        }}
      >
        Cancel and sign out
      </button>
    </motion.div>
  );
};

export default MfaVerificationSection;
