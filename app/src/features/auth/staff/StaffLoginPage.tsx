import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import RecoveryVerifySection from '../login/RecoveryVerifySection';
import MfaVerificationSection from '../login/MfaVerificationSection';
import StaffEmailEntrySection from './components/StaffEmailEntrySection';
import { useStaffEmailOtpLogin } from './hooks/useStaffEmailOtpLogin';

const PUBLIC_APP = 'https://mindlight.studio';

/**
 * Staff-only sign-in for the staff shell, separate from the public marketing site.
 * Email OTP only (no password). Not used on the public marketing site — see {@link LoginPage}.
 */
const StaffLoginPage = () => {
  const flow = useStaffEmailOtpLogin();

  useEffect(() => {
    document.title = 'Mind Light — Staff sign in';
  }, []);

  return (
    <div
      className="ml-fit-window"
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(180deg, #F8F4EA 0%, #F4EEE1 100%)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        className="ml-fit-column"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'var(--ml-fit-login-padding)',
          zIndex: 2,
          minHeight: 0,
          width: '100%',
        }}
      >
        <div
          className="ml-fit-column"
          style={{
            width: '100%',
            maxWidth: '420px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            flex: 1,
            justifyContent: 'center',
            minHeight: 0,
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ marginBottom: '0.35rem' }}
          >
            <img
              src="/images/mind-light-logo-white.png"
              alt="Mind Light"
              style={{
                height: 'clamp(72px, 11vh, 100px)',
                filter: 'invert(1) brightness(0.2)',
              }}
            />
          </motion.div>
          <p
            style={{
              margin: '0 0 1rem',
              fontSize: '0.88rem',
              color: '#555',
              fontWeight: 600,
              textAlign: 'center',
              maxWidth: '340px',
              lineHeight: 1.45,
            }}
          >
            Staff workspace — enter your <strong>@mindlight.studio</strong> email; we will email you
            a sign-in code. Public nonprofit signup lives on{' '}
            <a href={PUBLIC_APP} style={{ color: '#b8941f', fontWeight: 700 }}>
              mindlight.studio
            </a>
            .
          </p>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              width: '100%',
              background: '#ffffff',
              border: '1px solid #e5e5e5',
              borderRadius: '12px',
              padding:
                'clamp(1.4rem, 2.8vh, 2.5rem) clamp(1.25rem, 2vw, 2rem) clamp(1.25rem, 2.5vh, 2rem)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
              position: 'relative',
            }}
          >
            <AnimatePresence mode="wait">
              {flow.loginStage === 'staff_email' && (
                <StaffEmailEntrySection
                  email={flow.email}
                  setEmail={flow.setEmail}
                  loading={flow.loading}
                  errorMessage={flow.displayError}
                  onSubmit={flow.handleSendCode}
                />
              )}
              {flow.loginStage === 'mfa_verification' && (
                <MfaVerificationSection
                  otpCode={flow.otpCode}
                  otpRefs={flow.otpRefs}
                  handleOtpChange={flow.handleOtpChange}
                  handleOtpKeyDown={flow.handleOtpKeyDown}
                  loading={flow.loading}
                  handleVerifyMfa={flow.handleVerifyMfaSubmit}
                  handleCancel={flow.handleMfaCancel}
                />
              )}
              {flow.loginStage === 'staff_otp' && (
                <RecoveryVerifySection
                  recoveryInput={flow.pendingOtpEmail}
                  otpDigitLength={flow.emailOtpDigitLen}
                  otpCode={flow.otpCode}
                  setOtpCode={flow.setOtpCode}
                  otpRefs={flow.otpRefs}
                  handleOtpChange={flow.handleOtpChange}
                  handleOtpKeyDown={flow.handleOtpKeyDown}
                  handleVerifyRecovery={flow.handleVerifyEmailOtp}
                  setLoginStage={() => {}}
                  verificationTitle="Check your email"
                  onResendCode={flow.handleResendEmailCode}
                  onUseDifferentEmail={flow.handleUseDifferentEmail}
                />
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        <div
          style={{
            width: '100%',
            textAlign: 'center',
            padding: '1rem',
            color: '#706e6b',
            fontSize: '12px',
          }}
        >
          © 2026 Mind Light, PBC. All rights reserved. |{' '}
          <a
            href="https://mindlight.studio/privacy"
            style={{ color: '#D4AF37', textDecoration: 'none', fontWeight: '700' }}
          >
            Privacy
          </a>
        </div>
      </div>

      <AnimatePresence>
        {flow.displayError && flow.loginStage !== 'staff_email' ? (
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            style={{
              position: 'absolute',
              bottom: '2rem',
              right: '2rem',
              background: '#e74c3c',
              color: '#fff',
              padding: '1rem 2rem',
              borderRadius: '12px',
              fontWeight: '800',
              fontSize: '0.85rem',
              zIndex: 100,
            }}
          >
            {flow.displayError}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default StaffLoginPage;
