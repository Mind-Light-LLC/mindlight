import React from 'react';
import { Check } from 'lucide-react';
import {
  getStatusLabel,
  getStepScreenReaderState,
  getStepState,
  statusIndex,
} from './reviewStatusModel';
import { STORE_SHARING_COPY } from './storeSharingCopy';
import { STORE_REVIEW_STEPS, type StoreReviewStatus } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface ReviewStepperProps {
  status: StoreReviewStatus;
}

export const ReviewStepper: React.FC<ReviewStepperProps> = ({ status }) => {
  const currentIdx = statusIndex(status);

  return (
    <ol aria-label={STORE_SHARING_COPY.stepperLabel} className={styles.stepper}>
      {STORE_REVIEW_STEPS.map((step, index) => {
        const state = getStepState(step, status);
        const label = getStatusLabel(step);
        const srState = getStepScreenReaderState(state);
        const itemClass =
          state === 'current'
            ? `${styles.stepItem} ${styles.stepCurrent}`
            : state === 'done'
              ? `${styles.stepItem} ${styles.stepDone}`
              : styles.stepItem;

        return (
          <React.Fragment key={step}>
            <li aria-current={state === 'current' ? 'step' : undefined} className={itemClass}>
              {state === 'done' ? (
                <span aria-hidden="true" className={styles.stepCircleDone}>
                  <Check size={11} strokeWidth={3} />
                </span>
              ) : state === 'current' ? (
                <span aria-hidden="true" className={styles.stepCircleCurrent}>
                  <span className={styles.stepCurrentDot} />
                </span>
              ) : (
                <span aria-hidden="true" className={styles.stepCirclePending} />
              )}
              <span>{label}</span>
              <span className={styles.srOnly}>{` (${srState})`}</span>
            </li>
            {index < STORE_REVIEW_STEPS.length - 1 ? (
              <li
                aria-hidden="true"
                className={
                  index + 1 <= currentIdx
                    ? `${styles.stepConnector} ${styles.stepConnectorReached}`
                    : styles.stepConnector
                }
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </ol>
  );
};
