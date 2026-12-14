import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  readMagicPacketByToken,
  replyToMagicPacket,
  type MagicPacketViewPayload,
} from '@api/domains/network/magicPacketApi';
import { MagicPacketViewerPage, type MagicPacketReplyDraft } from './MagicPacketViewerPage';

export const MagicPacketRoutePage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [packet, setPacket] = useState<MagicPacketViewPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);
  const [replyErrorMessage, setReplyErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    const trimmed = token.trim();
    if (!trimmed) {
      setPacket(null);
      setErrorMessage('This sealed packet link is missing its access token.');
      setIsLoading(false);
      return undefined;
    }

    setIsLoading(true);
    setErrorMessage(null);

    void readMagicPacketByToken(trimmed).then((res) => {
      if (cancelled) return;
      if (res.error || !res.data) {
        setPacket(null);
        setErrorMessage(
          res.error?.message ?? 'This sealed packet link is invalid, expired, or revoked.',
        );
      } else {
        setPacket(res.data);
        setErrorMessage(null);
      }
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [token, reloadNonce]);

  const handleRetry = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleSubmitReply = useCallback(
    async (draft: MagicPacketReplyDraft): Promise<void> => {
      setIsSubmittingReply(true);
      setReplyErrorMessage(null);
      try {
        const res = await replyToMagicPacket({
          rawToken: token,
          authorName: draft.authorName,
          body: draft.body,
          citationId: draft.citationId,
        });
        if (res.error || !res.data) {
          setReplyErrorMessage(
            res.error?.message ?? 'Could not deliver clarification reply. Try again.',
          );
          return;
        }
        const createdReply = res.data;
        setPacket((prev) =>
          prev
            ? {
                ...prev,
                status: 'replied',
                replies: [...prev.replies, createdReply],
              }
            : prev,
        );
      } finally {
        setIsSubmittingReply(false);
      }
    },
    [token],
  );

  const handleClaimWorkspace = useCallback(
    (nonprofitId: string, threadId: string) => {
      navigate(
        `/create-account?claimNonprofit=${encodeURIComponent(nonprofitId)}&thread=${encodeURIComponent(threadId)}`,
      );
    },
    [navigate],
  );

  return (
    <MagicPacketViewerPage
      packet={packet}
      isLoading={isLoading}
      errorMessage={errorMessage}
      isSubmittingReply={isSubmittingReply}
      replyErrorMessage={replyErrorMessage}
      onRetry={handleRetry}
      onSubmitReply={handleSubmitReply}
      onClaimWorkspace={handleClaimWorkspace}
    />
  );
};

export default MagicPacketRoutePage;
