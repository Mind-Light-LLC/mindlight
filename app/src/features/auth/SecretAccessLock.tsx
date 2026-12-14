import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaLock, FaKey, FaUserSecret, FaTimes, FaSpinner } from 'react-icons/fa';
import { useAuth } from '@contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router';

const SecretAccessLock = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState(() => localStorage.getItem('mindlight_admin_email') || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  // Only show the lock on map/discovery views
  const isMapPage = location.pathname === '/map' || location.pathname === '/donormap';
  if (!isMapPage) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { error: signInError } = await signIn(email, password);
      if (signInError) throw signInError;

      // Success
      localStorage.setItem('mindlight_admin_email', email);
      setIsOpen(false);
      setPassword('');
      navigate('/dashboard');
    } catch (err) {
      console.error('Auth Failure:', err);
      setError(err.message || 'Neural Link Failure. Access Denied.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* The Lock Trigger */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.2 }}
        whileHover={{ opacity: 1, scale: 1.1 }}
        style={{
          position: 'fixed',
          bottom: '25px',
          left: '25px',
          zIndex: 99999, // Ensure it's above sidebars
          cursor: 'pointer',
          color: '#D4AF37',
          fontSize: '0.8rem',
          filter: 'drop-shadow(0 0 5px rgba(0,0,0,0.3))',
          transition: 'all 0.3s ease',
        }}
        onClick={() => setIsOpen(true)}
      >
        <FaLock />
      </motion.div>

      {/* The Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0,0,0,0.85)',
              backdropFilter: 'blur(5px)',
              zIndex: 9001,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsOpen(false);
            }}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              style={{
                background: '#1a1a1a',
                border: '1px solid #D4AF37',
                padding: '2rem',
                width: '350px',
                borderRadius: '4px',
                boxShadow: '0 0 30px rgba(212, 175, 55, 0.2)',
                position: 'relative',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setIsOpen(false)}
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  background: 'transparent',
                  border: 'none',
                  color: '#666',
                  cursor: 'pointer',
                }}
              >
                <FaTimes />
              </button>

              <div style={{ textAlign: 'center', marginBottom: '1.5rem', color: '#D4AF37' }}>
                <FaUserSecret size={30} style={{ marginBottom: '1rem' }} />
                <h3
                  style={{
                    fontFamily: 'Manrope, sans-serif',
                    letterSpacing: '2px',
                    fontSize: '1rem',
                  }}
                >
                  RESTRICTED ACCESS
                </h3>
              </div>

              <form
                onSubmit={handleSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
              >
                <div style={{ position: 'relative' }}>
                  <FaUserSecret
                    style={{ position: 'absolute', left: '10px', top: '12px', color: '#666' }}
                  />
                  <input
                    type="email"
                    placeholder="Identity"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 10px 10px 35px',
                      background: '#0a0a0a',
                      border: '1px solid #333',
                      color: '#fff',
                      fontFamily: 'Manrope, sans-serif',
                      outline: 'none',
                    }}
                    autoFocus={!email}
                  />
                </div>

                <div style={{ position: 'relative' }}>
                  <FaKey
                    style={{ position: 'absolute', left: '10px', top: '12px', color: '#666' }}
                  />
                  <input
                    type="password"
                    placeholder="Access Key"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 10px 10px 35px',
                      background: '#0a0a0a',
                      border: '1px solid #333',
                      color: '#fff',
                      fontFamily: 'Manrope, sans-serif',
                      outline: 'none',
                    }}
                    autoFocus={!!email}
                  />
                </div>

                {error && (
                  <div
                    style={{
                      color: '#ff4444',
                      fontSize: '0.8rem',
                      textAlign: 'center',
                      fontFamily: 'Manrope, sans-serif',
                    }}
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    background: '#D4AF37',
                    color: '#000',
                    border: 'none',
                    padding: '10px',
                    fontWeight: 'bold',
                    letterSpacing: '2px',
                    cursor: 'pointer',
                    marginTop: '1rem',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: '10px',
                    transition: 'opacity 0.2s',
                  }}
                >
                  {loading && <FaSpinner className="fa-spin" />}
                  AUTHENTICATE
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default SecretAccessLock;
