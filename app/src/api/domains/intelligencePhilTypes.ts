/**
 * Typed payloads for Phil edge (`phil-ops` / `phil`) calls from the web app.
 */

export interface PhilAttachmentForTactical {
  id: string;
  fileName?: string;
  fileKind?: string;
  mimeType?: string | null;
  publicUrl?: string | null;
  summary?: string | null;
  previewText?: string | null;
}

export interface TacticalAgentParams {
  nonprofitId: string;
  assistantKey: string;
  profileId: string | null;
  taskId: string | null;
  conversationId: string | null;
  capabilityKey: string | null;
  prompt: string;
  history: Array<{ role: string; content: string }>;
  attachmentIds: string[];
  attachments: PhilAttachmentForTactical[];
  philSettings: Record<string, unknown> | null;
  dataCensus: unknown;
  userProfile: unknown;
  memberContext: unknown;
  modeKey: string | null;
  sourceContext: Record<string, unknown> | null;
  canvasContext: Record<string, unknown> | null;
  /** Partner API toggles from Phil UI (e.g. `candid`). */
  partnerDataSources?: string[];
  /** Correlates one user send with browser console, Sentry, and phil edge logs. */
  clientDebugId?: string | null;
}
