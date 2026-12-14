import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router';

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <>
      <Helmet>
        <title>Page Not Found | Mind Light</title>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>
      <div
        style={{
          padding: '2rem',
          textAlign: 'center',
          background: '#080808',
          color: '#F5EFE0',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          fontFamily: '"Manrope", -apple-system, sans-serif',
        }}
      >
        <h1
          style={{
            color: '#fff',
            fontSize: '6rem',
            fontWeight: '900',
            marginBottom: '0.5rem',
            letterSpacing: '-4px',
            fontFamily: 'Manrope, sans-serif',
          }}
        >
          404
        </h1>
        <h2
          style={{
            fontSize: '1.8rem',
            marginBottom: '1.5rem',
            fontWeight: 'bold',
            color: '#D4AF37',
          }}
        >
          Page Not Found
        </h2>
        <p
          style={{
            maxWidth: '500px',
            margin: '0 auto 2.5rem auto',
            lineHeight: '1.7',
            color: 'rgba(245, 239, 224, 0.6)',
            fontSize: '1.1rem',
          }}
        >
          The link you followed may be broken or the page has been moved. We recommend returning to
          the primary discovery map.
        </p>
        <button
          onClick={() => navigate('/')}
          style={{
            padding: '1rem 2.5rem',
            background: '#D4AF37',
            color: '#000',
            border: 'none',
            borderRadius: '12px',
            cursor: 'pointer',
            fontWeight: '700',
            fontSize: '0.9rem',
            transition: 'all 0.2s ease',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.filter = 'brightness(1.1)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.filter = 'brightness(1)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          Return to home
        </button>
      </div>
    </>
  );
};

export default NotFound;
