import React from 'react';
import { motion } from 'framer-motion';
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import { GoogleSignInButton } from './GoogleSignInButton';

const EntranceSection = ({
  username,
  setUsername,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  loading,
  handleInitialEntry,
  onEmailBlur,
  onStartTrial,
  passwordless = false,
  primaryCtaLabel,
  supportingText,
  identityResolved = false,
  showForgotPassword = true,
  onGoogleSignIn,
}: {
  username: string;
  setUsername: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
  loading: boolean;
  handleInitialEntry: (e: React.FormEvent) => void;
  /** Probes the address for a registered identity provider so the CTA can name the door. */
  onEmailBlur?: (email: string) => void;
  onStartTrial?: () => void;
  passwordless?: boolean;
  primaryCtaLabel?: string;
  supportingText?: string;
  identityResolved?: boolean;
  showForgotPassword?: boolean;
  onGoogleSignIn?: () => void;
}) => {
  return (
    <motion.div
      key="entrance"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <form onSubmit={handleInitialEntry}>
        {/* Autofill Honeypot */}
        <div
          style={{
            position: 'absolute',
            opacity: 0,
            height: 0,
            width: 0,
            overflow: 'hidden',
            zIndex: -1,
          }}
        >
          <input type="text" name="fake_username" tabIndex={-1} />
          <input type="password" name="fake_password" tabIndex={-1} />
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label
            htmlFor="ml_terminal_access_id"
            style={{
              display: 'block',
              color: '#3e3e3c',
              fontSize: '12px',
              marginBottom: '8px',
              fontWeight: '500',
            }}
          >
            Work email address
          </label>
          <input
            type="email"
            inputMode="email"
            name="ml_terminal_access_id"
            id="ml_terminal_access_id"
            autoComplete="email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            placeholder="name@organization.org"
            style={{
              width: '100%',
              padding: '11px 13px',
              background: '#fff',
              border: '1px solid #dddbda',
              borderRadius: '10px',
              color: '#181818',
              fontSize: '14px',
              outline: 'none',
              transition: 'border 0.15s ease, box-shadow 0.15s ease',
              boxSizing: 'border-box',
            }}
            onFocus={(e) => {
              e.currentTarget.style.border = '1px solid #D4AF37';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(212, 175, 55, 0.18)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.border = '1px solid #dddbda';
              e.currentTarget.style.boxShadow = 'none';
              onEmailBlur?.(e.target.value);
            }}
          />
        </div>

        {!passwordless ? (
          <div style={{ marginBottom: '1rem' }}>
            <label
              style={{
                display: 'block',
                color: '#3e3e3c',
                fontSize: '12px',
                marginBottom: '8px',
                fontWeight: '500',
              }}
            >
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                name="ml_terminal_secret_key"
                id="ml_terminal_secret_key"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Enter your password"
                style={{
                  width: '100%',
                  padding: '11px 13px',
                  paddingRight: '40px',
                  background: '#fff',
                  border: '1px solid #dddbda',
                  borderRadius: '10px',
                  color: '#181818',
                  fontSize: '14px',
                  outline: 'none',
                  transition: 'border 0.15s ease, box-shadow 0.15s ease',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.border = '1px solid #D4AF37';
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(212, 175, 55, 0.18)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.border = '1px solid #dddbda';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#999',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px',
                }}
              >
                {showPassword ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
              </button>
            </div>
          </div>
        ) : (
          <motion.div
            layout
            aria-live="polite"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              minHeight: '34px',
              margin: '0 0 0.75rem',
              padding: identityResolved ? '8px 10px' : '0',
              borderRadius: '9px',
              background: identityResolved ? '#f8f5ec' : 'transparent',
              transition: 'background 180ms ease, padding 180ms ease',
            }}
          >
            {identityResolved ? (
              <span
                aria-hidden="true"
                style={{
                  width: '7px',
                  height: '7px',
                  marginTop: '5px',
                  borderRadius: '50%',
                  background: '#B38B20',
                  flex: '0 0 auto',
                }}
              />
            ) : null}
            <motion.p
              key={supportingText}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ margin: 0, fontSize: '12px', lineHeight: 1.5, color: '#6b6560' }}
            >
              {supportingText || "We'll email you a one-time code to access your dashboard."}
            </motion.p>
          </motion.div>
        )}

        {/* Login Button */}
        <button
          type="submit"
          className="ml-auth-glass-cta"
          disabled={loading}
          style={{ marginBottom: '0.75rem' }}
        >
          <motion.span
            key={loading ? 'loading' : primaryCtaLabel}
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {loading ? 'Continuing...' : primaryCtaLabel || 'Sign in'}
          </motion.span>
        </button>

        {onGoogleSignIn ? <GoogleSignInButton disabled={loading} onClick={onGoogleSignIn} /> : null}

        {/* Forgot Password */}
        {showForgotPassword ? (
          <div style={{ textAlign: 'right' }}>
            <button
              type="button"
              onClick={() => {
                const event = new CustomEvent('ml-forgot-password');
                window.dispatchEvent(event);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#8c857e',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Forgot password?
            </button>
          </div>
        ) : null}
      </form>

      {/* Start Trial */}
      {onStartTrial && (
        <div style={{ marginTop: '1.25rem', textAlign: 'center' }}>
          <button
            type="button"
            onClick={onStartTrial}
            style={{
              background: 'none',
              border: 'none',
              color: '#6b7280',
              fontSize: '13px',
              cursor: 'pointer',
              fontWeight: '500',
              padding: 0,
            }}
          >
            New to Mind Light?{' '}
            <span style={{ color: '#0B0B0B', fontWeight: 600 }}>Create an account</span>
          </button>
        </div>
      )}
    </motion.div>
  );
};

export default EntranceSection;
