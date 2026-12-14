import React from 'react';
import { Link } from 'react-router';
import { LanguageSwitcher } from '@features/language-switcher';
import { PRIVACY_POLICY_ROUTE, TERMS_ROUTE } from '@lib/legal/legalVersions';

export interface AuthTrustFooterProps {
  variant: 'login' | 'signup';
}

const ShieldIcon = () => (
  <svg width="11" height="13" viewBox="0 0 11 13" fill="none" aria-hidden="true">
    <path
      d="M5.5 0.75 1 2.5v3.25c0 3 2 5.25 4.5 6.5 2.5-1.25 4.5-3.5 4.5-6.5V2.5L5.5 0.75Z"
      stroke="#9a938b"
      strokeWidth="0.9"
      fill="none"
    />
  </svg>
);

const Dot = () => (
  <span
    aria-hidden="true"
    style={{ width: 3, height: 3, borderRadius: 999, background: '#c9c2ba' }}
  />
);

const trustRowStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '10px',
  color: '#8c857e',
  fontSize: '11px',
  letterSpacing: '0.01em',
};

const legalLinkStyle: React.CSSProperties = {
  color: '#6b7280',
  textDecoration: 'underline',
};

const AuthTrustFooter = ({ variant }: AuthTrustFooterProps) => {
  const signup = variant === 'signup';
  return (
    <div
      style={{
        width: '100%',
        maxWidth: '420px',
        margin: '1rem auto 0',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      {/*
        THE LANGUAGE CONTROL ON THE WAY IN, now sign-up only.

        This footer is shared by every auth screen, so it used to place the
        switcher on sign-in as well. Removed from sign-in on founder direction
        2026-08-04: a returning user already has a stored locale (localStorage
        while anonymous, `profiles.preferred_locale` once signed in), so the
        control was asking a question that had already been answered, on the one
        screen that should be a single field and a button.

        It stays on sign-up because that is where the answer does not exist yet:
        a person creating an account has no organization and no stored
        preference, so nothing in the product can infer their language for them,
        and the choice they make here survives authentication.
      */}
      {signup ? <LanguageSwitcher /> : null}

      <span aria-label="Security and verification" style={trustRowStyle}>
        <ShieldIcon />
        <span>Encrypted</span>
        {/*
          NOTE, not fixed here: "IRS EIN verified" is a United States claim shown
          to every visitor on earth, and it is false for a Canadian or Australian
          charity signing up. It belongs to the jurisdiction work, not to this
          placement change, so it is left alone deliberately rather than quietly
          reworded in an unrelated diff.
        */}
        {signup ? (
          <>
            <Dot />
            <span>IRS EIN verified</span>
          </>
        ) : null}
      </span>
      <p style={{ fontSize: '11px', color: '#a8a29e', margin: 0 }}>
        {signup ? (
          /*
            No longer the assent mechanism. Acceptance is now an explicit
            checkbox in the signup form itself (LegalAssentCheckbox), recorded to
            public.legal_assents, because passive footer text is a sign-in wrap
            and the Ninth Circuit declined to enforce one in Chabolla v.
            ClassPass (Feb 2025). This line survives as a pointer to the
            documents, not as the agreement.
          */
          <>
            Read our{' '}
            <Link to={TERMS_ROUTE} style={legalLinkStyle}>
              Terms
            </Link>{' '}
            and{' '}
            <Link to={PRIVACY_POLICY_ROUTE} style={legalLinkStyle}>
              Privacy Policy
            </Link>
            .
          </>
        ) : (
          <>
            © 2026 Mind Light, PBC ·{' '}
            <Link to={PRIVACY_POLICY_ROUTE} style={legalLinkStyle}>
              Privacy
            </Link>{' '}
            ·{' '}
            <Link to={TERMS_ROUTE} style={legalLinkStyle}>
              Terms
            </Link>
          </>
        )}
      </p>
    </div>
  );
};

export default AuthTrustFooter;
