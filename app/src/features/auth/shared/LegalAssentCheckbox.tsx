import React from 'react';
import { Link } from 'react-router';
import Checkbox from '@components/ui/Checkbox';
import { PRIVACY_POLICY_ROUTE, TERMS_ROUTE } from '@lib/legal/legalVersions';

export interface LegalAssentCheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Rendered when the person tries to continue without ticking the box. */
  showError?: boolean;
  /** Distinguishes the input id when two signup surfaces mount on one page. */
  idSuffix?: string;
}

const CHECKBOX_ID_BASE = 'ml-legal-assent';

/**
 * The affirmative act of accepting the Terms and Privacy Policy.
 *
 * Unchecked on mount, and the surrounding form must refuse to submit until it is
 * ticked. That is the whole point: what makes an online agreement enforceable is
 * proof of an affirmative step, and passive footer text is not one. The Ninth
 * Circuit, which the Terms' own governing-law clause selects, declined to
 * enforce a sign-in wrap on exactly these grounds in Chabolla v. ClassPass
 * (Feb 2025).
 *
 * The links open in a new tab so reading the document never destroys a
 * half-completed signup. Both are real routes: `/terms` and `/privacy-policy`.
 * The privacy link deliberately does NOT point at `/privacy`, which renders the
 * marketing Privacy Standards page rather than the policy.
 */
const LegalAssentCheckbox = ({
  checked,
  onChange,
  disabled = false,
  showError = false,
  idSuffix = '',
}: LegalAssentCheckboxProps) => {
  const inputId = `${CHECKBOX_ID_BASE}${idSuffix ? `-${idSuffix}` : ''}`;
  const errorId = `${inputId}-error`;

  const linkStyle: React.CSSProperties = {
    color: '#8a6d1f',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  };

  return (
    <div style={{ marginTop: '0.9rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
        <Checkbox
          id={inputId}
          checked={checked}
          disabled={disabled}
          aria-label="I have read and agree to the Terms of Service and the Privacy Policy"
          data-testid="legal-assent-checkbox"
          onChange={(event) => onChange(event.target.checked)}
          style={{ marginTop: '2px', flexShrink: 0 }}
        />
        <label
          htmlFor={inputId}
          style={{
            fontSize: '12.5px',
            lineHeight: 1.5,
            color: '#4b4640',
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          I have read and agree to the{' '}
          <Link to={TERMS_ROUTE} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            Terms of Service
          </Link>{' '}
          and the{' '}
          <Link
            to={PRIVACY_POLICY_ROUTE}
            target="_blank"
            rel="noopener noreferrer"
            style={linkStyle}
          >
            Privacy Policy
          </Link>
          .
        </label>
      </div>
      {showError ? (
        <p
          id={errorId}
          role="alert"
          style={{ margin: '6px 0 0 2.1rem', fontSize: '12px', color: '#b91c1c' }}
        >
          Please accept the Terms and Privacy Policy to continue.
        </p>
      ) : null}
    </div>
  );
};

export default LegalAssentCheckbox;
