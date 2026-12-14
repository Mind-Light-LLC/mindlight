import React, { useId, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  REDACTION_LOCK_EXCLUSIONS,
  type MagicPacketViewPayload,
} from '@api/domains/network/magicPacketApi';
import shared from './magicPacket.module.css';
import styles from './magicPacketViewer.module.css';

export interface MagicPacketReplyDraft {
  authorName: string;
  body: string;
  citationId: string | null;
}

export interface MagicPacketViewerPageProps {
  packet: MagicPacketViewPayload | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  isSubmittingReply?: boolean;
  replyErrorMessage?: string | null;
  onRetry?: () => void;
  onSubmitReply: (draft: MagicPacketReplyDraft) => Promise<void> | void;
  onClaimWorkspace?: (nonprofitId: string, threadId: string) => void;
}

const QUICK_CLARIFICATIONS = [
  'Please share the latest board-approved budget breakdown for this program.',
  'Could you confirm the measurement period for the cited outcome count?',
  'Is an updated Form 990 or independent audit attachment available?',
] as const;

export const MagicPacketViewerPage: React.FC<MagicPacketViewerPageProps> = ({
  packet,
  isLoading = false,
  errorMessage = null,
  isSubmittingReply = false,
  replyErrorMessage = null,
  onRetry,
  onSubmitReply,
  onClaimWorkspace,
}) => {
  const authorId = useId();
  const replyId = useId();
  const [selectedCitationId, setSelectedCitationId] = useState<string | null>(
    packet?.citations[0]?.id ?? null,
  );
  const [authorName, setAuthorName] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [localReplyError, setLocalReplyError] = useState<string | null>(null);
  const [replySentReceipt, setReplySentReceipt] = useState(false);

  if (isLoading) {
    return (
      <main className={styles.viewerPage} aria-busy="true" aria-label="Loading sealed packet">
        <section className={styles.stateShell} role="status">
          <h1 className={styles.viewerTitle}>Opening sealed packet</h1>
          <p className={styles.paperBody}>
            Verifying magic link token and loading redacted evidence citations.
          </p>
        </section>
      </main>
    );
  }

  if (errorMessage || !packet) {
    return (
      <main className={styles.viewerPage} aria-label="Sealed packet unavailable">
        <section className={styles.stateShell} role="alert">
          <div className={styles.metaRow}>
            <AlertCircle size={18} aria-hidden="true" />
            <span>Access unavailable</span>
          </div>
          <h1 className={styles.viewerTitle}>Sealed packet could not be opened</h1>
          <p className={styles.paperBody}>
            {errorMessage ??
              'This magic packet link may have expired or been revoked by the sender.'}
          </p>
          {onRetry ? (
            <div>
              <button type="button" className={shared.secondaryBtn} onClick={onRetry}>
                Try again
              </button>
            </div>
          ) : null}
        </section>
      </main>
    );
  }

  const activeCitation =
    packet.citations.find((c) => c.id === selectedCitationId) ?? packet.citations[0] ?? null;

  const handleQuickPrompt = (promptText: string): void => {
    setReplyBody(promptText);
    setLocalReplyError(null);
    setReplySentReceipt(false);
  };

  const handleReplySubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!authorName.trim()) {
      setLocalReplyError('Enter your name or role before sending a clarification.');
      return;
    }
    if (!replyBody.trim()) {
      setLocalReplyError('Enter a clarification question before sending.');
      return;
    }
    setLocalReplyError(null);
    await onSubmitReply({
      authorName: authorName.trim(),
      body: replyBody.trim(),
      citationId: activeCitation?.id ?? null,
    });
    setReplyBody('');
    setReplySentReceipt(true);
  };

  const displayedReplyError = replyErrorMessage ?? localReplyError;
  const deliveryLabel =
    packet.deliveryMode === 'live_time_bounded_room'
      ? 'Live Time-Bounded Room'
      : 'Frozen PDF Snapshot';

  return (
    <main className={styles.viewerPage} aria-label="Zero-signup sealed packet viewer">
      <header className={styles.viewerTopBar}>
        <div>
          <h1 className={styles.viewerTitle}>{packet.packetTitle}</h1>
          <div className={styles.metaRow}>
            <span>{packet.nonprofitName}</span>
            {packet.ein ? <span>EIN {packet.ein}</span> : null}
            <span>{deliveryLabel}</span>
            <span>No signup required</span>
          </div>
        </div>
      </header>

      <div className={styles.viewerGrid}>
        <article className={styles.paperSheet} aria-label="Sealed packet document sheet">
          <header className={styles.paperHeader}>
            <span className={styles.paperEyebrow}>Verified nonprofit record</span>
            <h2 className={styles.paperHeading}>{packet.nonprofitName}</h2>
            <div className={styles.metaRow}>
              <span>Sent {packet.sentAt}</span>
              <span>Expires {packet.expiresAt}</span>
            </div>
          </header>

          <div className={shared.redactionStrip} role="note" aria-label="Redaction lock guarantee">
            <ShieldCheck size={18} className={shared.redactionIcon} aria-hidden="true" />
            <div>
              <span className={shared.redactionTitle}>Redaction lock verified</span>
              <span>{packet.redactionNotice || REDACTION_LOCK_EXCLUSIONS}</span>
            </div>
          </div>

          {packet.sections.length === 0 ? (
            <div className={shared.emptyBox} role="status">
              No document sections were attached to this packet snapshot.
            </div>
          ) : (
            packet.sections.map((section) => (
              <section key={section.id} className={styles.paperSection}>
                <h3 className={styles.paperHeading}>{section.heading}</h3>
                <p className={styles.paperBody}>{section.body}</p>
                {section.citationIds.length > 0 ? (
                  <div className={styles.citationChipRow}>
                    {section.citationIds.map((citId, idx) => {
                      const citation = packet.citations.find((c) => c.id === citId);
                      if (!citation) return null;
                      const isActive = activeCitation?.id === citation.id;
                      return (
                        <button
                          key={citation.id}
                          type="button"
                          className={isActive ? shared.pillBtnActive : shared.pillBtn}
                          aria-pressed={isActive}
                          onClick={() => setSelectedCitationId(citation.id)}
                        >
                          <BookOpenCheck size={12} aria-hidden="true" />
                          <span>
                            [{idx + 1}] {citation.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            ))
          )}
        </article>

        <aside
          className={styles.evidenceRail}
          aria-label="Verified evidence and clarification rail"
        >
          <section className={shared.section} aria-label="Verified redacted citations">
            <h2 className={styles.railHeading}>Verified Evidence</h2>
            {packet.citations.length === 0 ? (
              <div className={shared.emptyBox} role="status">
                No citations attached to this packet.
              </div>
            ) : (
              <ul className={styles.citationList}>
                {packet.citations.map((citation) => {
                  const isActive = activeCitation?.id === citation.id;
                  return (
                    <li key={citation.id}>
                      <button
                        type="button"
                        className={isActive ? styles.citationCardActive : styles.citationCard}
                        aria-pressed={isActive}
                        onClick={() => setSelectedCitationId(citation.id)}
                      >
                        <strong>{citation.label}</strong>
                        <span className={shared.segmentHint}>
                          {citation.sourceSystem} | Verified {citation.verifiedAt}
                        </span>
                        <span>{citation.redactedSummary}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={shared.section} aria-label="Clarification reply">
            <h2 className={styles.railHeading}>Clarification Reply</h2>
            <div className={styles.citationChipRow} role="group" aria-label="One-click questions">
              {QUICK_CLARIFICATIONS.map((promptText, index) => (
                <button
                  key={promptText}
                  type="button"
                  className={shared.pillBtn}
                  onClick={() => handleQuickPrompt(promptText)}
                >
                  <MessageSquarePlus size={12} aria-hidden="true" />
                  <span>Quick question {index + 1}</span>
                </button>
              ))}
            </div>

            {displayedReplyError ? (
              <div className={shared.alertBox} role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{displayedReplyError}</span>
              </div>
            ) : null}

            {replySentReceipt ? (
              <div className={shared.redactionStrip} role="status">
                <CheckCircle2 size={16} className={shared.redactionIcon} aria-hidden="true" />
                <span>Clarification sent to {packet.nonprofitName}.</span>
              </div>
            ) : null}

            <form onSubmit={handleReplySubmit} className={shared.fieldGrid}>
              <div className={shared.field}>
                <label htmlFor={authorId} className={shared.fieldLabel}>
                  Your name and role
                </label>
                <input
                  id={authorId}
                  type="text"
                  className={shared.input}
                  value={authorName}
                  onChange={(event) => setAuthorName(event.target.value)}
                  placeholder="Elena Torres, Program Officer"
                  required
                />
              </div>
              <div className={shared.field}>
                <label htmlFor={replyId} className={shared.fieldLabel}>
                  Clarification message
                  {activeCitation ? ` (referencing ${activeCitation.label})` : ''}
                </label>
                <textarea
                  id={replyId}
                  rows={3}
                  className={shared.textarea}
                  value={replyBody}
                  onChange={(event) => setReplyBody(event.target.value)}
                  placeholder="Ask a question about any cited record."
                  required
                />
              </div>
              <button
                type="submit"
                className={shared.primaryBtn}
                disabled={isSubmittingReply || !authorName.trim() || !replyBody.trim()}
              >
                <Send size={14} aria-hidden="true" />
                <span>{isSubmittingReply ? 'Sending...' : 'Send clarification'}</span>
              </button>
            </form>

            {packet.replies.length > 0 ? (
              <ul className={styles.replyList} aria-label="Previous clarifications">
                {packet.replies.map((reply) => (
                  <li key={reply.id} className={styles.replyCard}>
                    <strong>{reply.authorLabel}</strong>
                    <span>{reply.body}</span>
                    <span className={shared.segmentHint}>{reply.createdAt}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {packet.canClaimWorkspace && onClaimWorkspace ? (
            <footer className={styles.claimFooter}>
              <span className={shared.segmentHint}>
                Want to track future grantee rooms and packets in one place?
              </span>
              <button
                type="button"
                className={shared.secondaryBtn}
                onClick={() => onClaimWorkspace(packet.nonprofitId, packet.threadId)}
              >
                <Building2 size={14} aria-hidden="true" />
                <span>Claim Foundation Workspace</span>
              </button>
            </footer>
          ) : null}
        </aside>
      </div>
    </main>
  );
};
