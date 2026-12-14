import React from 'react';
import { Link } from 'react-router';
import { styles } from './billing-page-styles';

interface BillingAuthRequiredProps {
  navigate: (path: string) => void;
}

const BillingAuthRequired = ({ navigate }: BillingAuthRequiredProps) => {
  return (
    <div style={styles.authRequired}>
      <p style={styles.authText}>Please sign in to view My Billing</p>
      <button type="button" onClick={() => navigate('/login')} style={styles.loginBtn}>
        Organization sign in
      </button>
      <Link to="/" style={styles.loginSecondaryLink}>
        Return home
      </Link>
    </div>
  );
};

export default BillingAuthRequired;
