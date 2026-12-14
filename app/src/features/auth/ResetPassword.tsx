import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { getSessionAuth, isAuthConfigured, updateUserAuth } from '@api/domains/auth';
import { CheckCircle, AlertCircle, Check } from 'lucide-react';
import { styles } from './ResetPassword/styles';

const signInPath = () => '/login';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isValidSession, setIsValidSession] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  // Focus state for styling
  const [pwFocused, setPwFocused] = useState(false);
  const [confirmPwFocused, setConfirmPwFocused] = useState(false);

  // Verify that we have a valid recovery session from the email link
  useEffect(() => {
    const checkSession = async () => {
      if (!isAuthConfigured()) {
        setError('Authentication is not configured.');
        setCheckingSession(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await getSessionAuth();
        if (session) {
          setIsValidSession(true);
        } else {
          setError('This password reset link has expired or is invalid. Please request a new one.');
        }
      } catch (err) {
        console.error('Session check error:', err);
        setError('Unable to verify your reset session. Please request a new link.');
      } finally {
        setCheckingSession(false);
      }
    };

    checkSession();
  }, []);

  const validatePassword = () => {
    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (password !== confirmPassword) {
      return 'Passwords do not match.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validatePassword();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await updateUserAuth({
        password,
      });

      if (updateError) {
        throw updateError;
      }

      setSuccess(true);

      // Redirect to login after a brief delay
      setTimeout(() => {
        navigate(signInPath());
      }, 3000);
    } catch (err) {
      console.error('Password update error:', err);
      setError(err.message || 'Failed to update password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isPasswordStrong = password.length >= 8;

  if (checkingSession) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={styles.loadingText}>Checking your reset link...</div>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div style={styles.container}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          style={styles.card}
        >
          <CheckCircle
            size={48}
            color="#059669"
            style={{ marginBottom: '1.5rem', margin: '0 auto 1.5rem' }}
          />
          <h2 style={styles.title}>Password updated</h2>
          <p style={styles.subtitle}>Your password is updated. Taking you back to sign in.</p>
          <button onClick={() => navigate(signInPath())} style={styles.button}>
            Return to Login
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        style={styles.card}
      >
        <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'center' }}>
          <img
            src="/images/mind-light-logo-white.png"
            alt="Mind Light"
            style={{ height: '80px', filter: 'invert(1) brightness(0.1)' }}
          />
        </div>

        <h2 style={styles.title}>Reset your password</h2>
        <p style={{ ...styles.subtitle, marginBottom: '2.5rem' }}>
          Choose a new password for your Mind Light account.
        </p>

        {!isValidSession ? (
          <div style={styles.errorContainer}>
            <AlertCircle size={24} color="#E11D48" />
            <p style={styles.errorText}>{error}</p>
            <button
              onClick={() => navigate(signInPath())}
              style={{
                ...styles.button,
                marginTop: '1.5rem',
                background: '#e5e5e5',
                color: '#111',
              }}
            >
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={styles.form}>
            {/* Primary Password Input */}
            <div style={styles.inputGroup}>
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setPwFocused(true)}
                  onBlur={() => setPwFocused(false)}
                  placeholder="New Password"
                  style={{
                    ...styles.input,
                    borderColor: isPasswordStrong ? '#059669' : pwFocused ? '#111' : '#e5e5e5',
                    boxShadow: isPasswordStrong
                      ? '0 0 0 1px #059669'
                      : pwFocused
                        ? '0 0 0 1px #111'
                        : 'inset 0 2px 4px rgba(0,0,0,0.01)',
                    background: pwFocused || isPasswordStrong ? '#fff' : '#fcfcfc',
                    paddingRight: isPasswordStrong ? '140px' : '16px',
                  }}
                  autoFocus
                  required
                />

                {/* Success indicator inside textbook */}
                <AnimatePresence>
                  {isPasswordStrong && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8, x: 10 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.8, x: 10 }}
                      style={{
                        position: 'absolute',
                        right: '16px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: '#059669', // Premium green
                        fontSize: '12px',
                        fontWeight: '700',
                        pointerEvents: 'none',
                        background: '#fff',
                        padding: '0 4px',
                      }}
                    >
                      Strong password <Check size={14} strokeWidth={3} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Conditionally reveal confirm password ONLY when first is strong */}
            <AnimatePresence>
              {isPasswordStrong && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: -10 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -10 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  style={{ overflow: 'hidden' }}
                >
                  <div style={{ position: 'relative', marginTop: '1rem' }}>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      onFocus={() => setConfirmPwFocused(true)}
                      onBlur={() => setConfirmPwFocused(false)}
                      placeholder="Verify New Password"
                      style={{
                        ...styles.input,
                        borderColor:
                          password && password === confirmPassword
                            ? '#059669'
                            : confirmPwFocused
                              ? '#111'
                              : '#e5e5e5',
                        boxShadow:
                          password && password === confirmPassword
                            ? '0 0 0 1px #059669'
                            : confirmPwFocused
                              ? '0 0 0 1px #111'
                              : 'inset 0 2px 4px rgba(0,0,0,0.01)',
                        background:
                          confirmPwFocused || (password && password === confirmPassword)
                            ? '#fff'
                            : '#fcfcfc',
                      }}
                      required
                    />
                    <AnimatePresence>
                      {password && password === confirmPassword && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          style={{
                            position: 'absolute',
                            right: '16px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: '#059669',
                          }}
                        >
                          <Check size={18} strokeWidth={3} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  style={{ overflow: 'hidden' }}
                >
                  <div style={styles.errorBanner}>
                    <AlertCircle size={16} />
                    {error}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={loading || !isPasswordStrong || password !== confirmPassword}
              style={{
                ...styles.button,
                marginTop: '0.5rem',
                opacity: loading || !isPasswordStrong || password !== confirmPassword ? 0.4 : 1,
                cursor:
                  loading || !isPasswordStrong || password !== confirmPassword
                    ? 'not-allowed'
                    : 'pointer',
                boxShadow:
                  loading || !isPasswordStrong || password !== confirmPassword
                    ? 'none'
                    : '0 8px 24px rgba(0,0,0,0.12)',
              }}
            >
              {loading ? 'Committing...' : 'Finalize Credentials'}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
};

export default ResetPassword;
