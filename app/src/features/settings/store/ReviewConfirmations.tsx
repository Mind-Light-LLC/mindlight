import React, { useId } from 'react';
import Checkbox from '@components/ui/Checkbox';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { STORE_SHARING_COPY, describeConfirmedAt } from './storeSharingCopy';
import type { StoreSharingAssertions } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface ReviewConfirmationsProps {
  values: StoreSharingAssertions;
  onChange: (next: StoreSharingAssertions) => void;
  locked: boolean;
  termsHref: string;
  confirmedAt?: string | null;
}

export const ReviewConfirmations: React.FC<ReviewConfirmationsProps> = ({
  values,
  onChange,
  locked,
  termsHref,
  confirmedAt = null,
}) => {
  const noClientId = useId();
  const termsId = useId();
  const confirmedLine = locked ? describeConfirmedAt(confirmedAt) : null;
  const labelClass = locked
    ? `${styles.confirmLabel} ${styles.confirmLabelLocked}`
    : styles.confirmLabel;

  return (
    <div className={styles.confirmBox}>
      <label htmlFor={noClientId} className={labelClass}>
        <Checkbox
          id={noClientId}
          checked={values.noClientInfo}
          disabled={locked}
          size={16}
          color={T.gold}
          style={{ marginTop: 1 }}
          onChange={(event) => onChange({ ...values, noClientInfo: event.target.checked })}
        />
        <span>{STORE_SHARING_COPY.confirmNoClientInfo}</span>
      </label>

      <label htmlFor={termsId} className={labelClass}>
        <Checkbox
          id={termsId}
          checked={values.acceptedTerms}
          disabled={locked}
          size={16}
          color={T.gold}
          style={{ marginTop: 1 }}
          onChange={(event) => onChange({ ...values, acceptedTerms: event.target.checked })}
        />
        <span>
          {STORE_SHARING_COPY.confirmTermsPrefix}
          <a
            href={termsHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.confirmLink}
            onClick={(event) => event.stopPropagation()}
          >
            {STORE_SHARING_COPY.confirmTermsLinkText}
          </a>
        </span>
      </label>

      {confirmedLine ? <p className={styles.confirmMeta}>{confirmedLine}</p> : null}
    </div>
  );
};
