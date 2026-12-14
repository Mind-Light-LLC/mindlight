/**
 * The durable half of a chat attachment.
 *
 * A file dropped into Phil goes two places on purpose, and the split is the
 * whole design:
 *
 *   1. `phil-attachments`, ephemeral. Handed to the model as a short-lived
 *      signed URL so it can READ the document and ANSWER the question asked
 *      about it, then deleted in the send handler's finally block. That copy
 *      belongs to the turn.
 *   2. `nonprofit-assets/<npId>/workspace/`, durable, via the shared
 *      `uploadWorkspaceFile` contract. That copy belongs to the organisation:
 *      it is listed in Files, previewable, and picked up by the trigger on
 *      `workspace_files` that enqueues it for Phil's knowledge indexer.
 *
 * Before this existed, a user who showed Phil a PDF got an answer and then
 * could never find the file again, and no row recorded that it had ever
 * existed.
 *
 * NO DISCIPLINE IS PASSED. A file arriving through chat carries no reliable
 * signal about what it is, so it is filed as unfiled and the indexer says
 * "currently unfiled" out loud. Inferring a discipline from a filename here is
 * exactly the guess this contract exists to refuse.
 *
 * FAIL-SOFT BY CONTRACT. Keeping the org's copy must never cost the user their
 * answer: the model has already been handed the bytes by the time this runs, so
 * a failure here is logged and swallowed. The reverse is not true, which is why
 * the ephemeral upload still throws in the send handler.
 */

import { uploadWorkspaceFile } from '@api';

export interface FileIntakeArgs {
  nonprofitId: string;
  file: File;
  userId?: string | null;
}

/**
 * Keep an org copy of a chat attachment. Returns the new `workspace_files` id,
 * or null when it could not be kept. Never throws.
 */
export async function keepChatAttachment(args: FileIntakeArgs): Promise<string | null> {
  if (!args.nonprofitId || !args.file) return null;
  try {
    const result = await uploadWorkspaceFile({
      nonprofitId: args.nonprofitId,
      file: args.file,
      source: 'phil_chat',
      uploadedBy: args.userId ?? null,
      // Deliberately no discipline and no folder: see the module note.
    });
    if (result.error || !result.data) {
      console.warn('[Phil] could not keep an org copy of the attachment:', result.error?.message);
      return null;
    }
    return result.data.id;
  } catch (error) {
    console.warn('[Phil] attachment intake failed:', error);
    return null;
  }
}
