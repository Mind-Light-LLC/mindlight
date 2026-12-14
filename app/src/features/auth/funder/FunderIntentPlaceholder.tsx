import React from 'react';
import { Link } from 'react-router';
import { Landmark, ArrowRight } from 'lucide-react';
import BrandShowcase from '../login/BrandShowcase';
import AuthTrustFooter from '../shared/AuthTrustFooter';
import '../shared/authGlass.css';
import {
  DISPLAY_FONT_STACK,
  AUTH_UI_FONT_STACK,
} from '../createAccount/components/createAccountFieldStyles';

const PANEL_BG = 'linear-gradient(180deg, #F8F4EA 0%, #F4EEE1 100%)';

/**
 * Funder door landing. The full funder oversight workspace (portfolio, grant
 * tracking, donor oversight) is a later slice. This screen is honest about that:
 * the account exists, the intent is recorded, the workspace is still being built.
 * It reads no donation data and links to no dashboard.
 */
const FunderIntentPlaceholder = () => {
  return (
    <div
      style={{
        height: '100dvh',
        width: '100vw',
        display: 'flex',
        flexDirection: 'row',
        background: '#080808',
        overflow: 'hidden',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <BrandShowcase />
      <div
        style={{
          flex: 1.15,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'clamp(1.25rem, 3vh, 2.5rem) clamp(1rem, 3vw, 2rem)',
          background: PANEL_BG,
          minHeight: 0,
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '420px',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
            <img
              src="/images/mind-light-logo.svg"
              alt="Mind Light"
              style={{ height: 'clamp(52px, 8vh, 72px)' }}
            />
          </div>
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e9e5dc',
              borderRadius: '20px',
              padding: 'clamp(1.35rem, 2.6vh, 2rem) clamp(1.25rem, 2vw, 1.75rem)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'rgba(212, 175, 55, 0.14)',
                marginBottom: '0.85rem',
              }}
            >
              <Landmark size={22} color="#B78B31" aria-hidden />
            </span>
            <h1
              style={{
                margin: '0 0 0.5rem',
                fontFamily: DISPLAY_FONT_STACK,
                fontSize: 'clamp(1.45rem, 2.1vw, 1.65rem)',
                fontWeight: 500,
                color: '#0B0B0B',
                letterSpacing: '-0.015em',
                lineHeight: 1.2,
              }}
            >
              Your funder account is ready
            </h1>
            <p
              style={{
                margin: '0 0 1rem',
                fontSize: '13.5px',
                lineHeight: 1.6,
                color: '#5f5a55',
                fontFamily: AUTH_UI_FONT_STACK,
              }}
            >
              We are building the funder workspace: portfolio tracking, grant management, and
              oversight of giving across your fund. It is not ready yet. We saved that you signed up
              as a funder and will reach out as we open it.
            </p>
            <p
              style={{
                margin: '0 0 1.25rem',
                fontSize: '13.5px',
                lineHeight: 1.6,
                color: '#5f5a55',
                fontFamily: AUTH_UI_FONT_STACK,
              }}
            >
              In the meantime, you can explore the nonprofit directory.
            </p>
            <Link
              to="/map"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '11px 16px',
                borderRadius: '12px',
                background: '#D4AF37',
                color: '#1a1407',
                fontFamily: AUTH_UI_FONT_STACK,
                fontSize: '14px',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Explore the directory
              <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>

        <AuthTrustFooter variant="signup" />
      </div>
    </div>
  );
};

export default FunderIntentPlaceholder;
