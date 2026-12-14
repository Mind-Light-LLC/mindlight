import React, { useEffect, useId, useState } from 'react';
import { AlertCircle, Mail, Send, Sparkles, X } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import styles from './networkWave1.module.css';

export interface WarmIntroDraft {
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
}

export interface WarmIntroSendPayload {
  recipientEmail: string;
  subject: string;
  body: string;
}

export interface WarmIntroModalProps {
  isOpen: boolean;
  draft: WarmIntroDraft;
  isSending?: boolean;
  errorMessage?: string | null;
  onConfirmSend: (payload: WarmIntroSendPayload) => Promise<void> | void;
  onClose: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const WarmIntroModal: React.FC<WarmIntroModalProps> = ({
  isOpen,
  draft,
  isSending = false,
  errorMessage = null,
  onConfirmSend,
  onClose,
}) => {
  const emailId = useId();
  const subjectId = useId();
  const bodyId = useId();

  const [recipientEmail, setRecipientEmail] = useState(draft.recipientEmail);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRecipientEmail(draft.recipientEmail);
      setSubject(draft.subject);
      setBody(draft.body);
      setLocalError(null);
    }
  }, [draft.body, draft.recipientEmail, draft.subject, isOpen]);

  if (!isOpen) return null;

  const trimmedEmail = recipientEmail.trim();
  const trimmedSubject = subject.trim();
  const trimmedBody = body.trim();
  const emailValid = EMAIL_PATTERN.test(trimmedEmail);
  const canSend = !isSending && emailValid && trimmedSubject.length > 0 && trimmedBody.length > 0;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!emailValid) {
      setLocalError('Enter a valid recipient email address before sending.');
      return;
    }
    if (!trimmedSubject || !trimmedBody) {
      setLocalError('Subject and message body are required before sending.');
      return;
    }
    setLocalError(null);
    await onConfirmSend({
      recipientEmail: trimmedEmail,
      subject: trimmedSubject,
      body: trimmedBody,
    });
  };

  const displayedError = errorMessage ?? localError;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" aria-label="Review and send warm intro">
      <div className={styles.modalShell}>
        <header className={styles.modalHeader}>
          <div className={styles.headingGroup}>
            <div className={styles.titleRow}>
              <Mail size={16} aria-hidden="true" />
              <h2 className={styles.title}>Warm Intro to {draft.recipientName}</h2>
              <span className={styles.badgeDirectory}>
                <Sparkles size={12} aria-hidden="true" />
                Phil draft
              </span>
            </div>
            <p className={styles.metaText}>
              Review and edit every field below. Nothing is sent until you click Send Warm Intro.
            </p>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close warm intro modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate>
          <div className={styles.modalBody}>
            {displayedError ? (
              <div className={styles.errorBox} role="alert">
                <div className={styles.titleRow}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              </div>
            ) : null}

            <div className={styles.field}>
              <label htmlFor={emailId} className={styles.fieldLabel}>
                Recipient email
              </label>
              <input
                id={emailId}
                type="email"
                className={styles.input}
                value={recipientEmail}
                onChange={(event) => {
                  setRecipientEmail(event.target.value);
                  setLocalError(null);
                }}
                placeholder="grants@foundation.org"
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor={subjectId} className={styles.fieldLabel}>
                Subject
              </label>
              <input
                id={subjectId}
                type="text"
                className={styles.input}
                value={subject}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setLocalError(null);
                }}
                placeholder="Introduction and shared data room link"
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor={bodyId} className={styles.fieldLabel}>
                Message body
              </label>
              <textarea
                id={bodyId}
                className={styles.textarea}
                rows={7}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  setLocalError(null);
                }}
                required
              />
            </div>
          </div>

          <footer className={styles.modalFooter}>
            <span className={styles.metaText}>
              Human confirmation required. Recipient can view and reply without signing up.
            </span>
            <div className={styles.cardActions}>
              <button type="button" className={styles.secondaryBtn} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className={styles.primaryBtn} disabled={!canSend}>
                <Send size={14} aria-hidden="true" />
                <span>{isSending ? 'Sending...' : 'Send Warm Intro'}</span>
              </button>
            </div>
          </footer>
        </form>
      </div>
    </Modal>
  );
};
