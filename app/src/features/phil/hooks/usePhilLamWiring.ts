import type { Dispatch, SetStateAction } from 'react';
import type { PhilMessage } from '../types';
import { useLamTaskActionRunner } from './useLamTaskActionRunner';
import { usePhilLamAutoExecute } from './usePhilLamAutoExecute';

/**
 * The workspace's LAM wiring in one seam: build the task-action runner, then
 * hand it to the post-message auto-executor.
 *
 * These two are always used together and the second is meaningless without the
 * first, so composing them here keeps the wiring honest (the auto-executor can
 * never be given a runner the body forgot to pass) and keeps
 * `PhilWorkspaceBody` under the modularity cap.
 */
export function usePhilLamWiring(params: {
  nonprofitId: string | null | undefined;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  conversationId: string | null;
  messages: PhilMessage[];
  setMessages: Dispatch<SetStateAction<PhilMessage[]>>;
}): ReturnType<typeof useLamTaskActionRunner> {
  const lamRunner = useLamTaskActionRunner({
    nonprofitId: params.nonprofitId,
    userId: params.userId,
    userEmail: params.userEmail,
    userName: params.userName,
    conversationId: params.conversationId,
    messages: params.messages,
  });

  usePhilLamAutoExecute({
    messages: params.messages,
    setMessages: params.setMessages,
    runAutoSafeOnly: lamRunner.runAutoSafeOnly,
    runNavigateOnly: lamRunner.runNavigateOnly,
  });

  return lamRunner;
}
