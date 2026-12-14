import type {
  ChangeEvent,
  Dispatch,
  MutableRefObject,
  ReactNode,
  RefObject,
  SetStateAction,
} from 'react';
import type { PhilCanvasContext } from './types';
import type { PhilSendOptions } from './hooks/usePhilNetwork';
import type { PhilUiAction } from './runtime/philEnvelope';
import type { QuickStartCard, QuickStartRankerInput } from './runtime/quickStartTypes';

export type PhilAccountSensor = ReturnType<
  typeof import('./hooks/useAccountSensor').useAccountSensor
>;

export type PhilWorkspaceShellProps = {
  nonprofit: { id?: string; name?: string | null } | null | undefined;
  user: { id?: string; email?: string | null; name?: string | null } | null | undefined;
  sensor: PhilAccountSensor;
  activeConversationId: string | null;
  attachment: File | null;
  setAttachment: Dispatch<SetStateAction<File | null>>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  handleFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  handleSend: (opts?: PhilSendOptions) => void;
  handleRewindFromMessage: (index: number) => void;
  handleUndoLastTurn: () => void;
  isReadOnlySharedThread: boolean;
  wrappedSetInput: (update: SetStateAction<string>) => void;
  isStacked: boolean;
  hasPendingOnboarding: boolean;
  savingOnboarding: boolean;
  onFirstRunOnboarding: (payload: {
    jobTitle: string;
    department: string;
    responsibilities: string;
    priorities: string;
    inviteEmails: string[];
  }) => Promise<void>;
  onQuickStart: (card: QuickStartCard) => void;
  quickStartRankerInput?: QuickStartRankerInput;
  /** Single entry: sheet lists Activity, Drafts, Memory console, Phil settings (each opens a closable modal). */
  onOpenWorkspaceToolsMenu: () => void;
  handleUiAction: (action: PhilUiAction) => void;
  canvasContextRef: MutableRefObject<PhilCanvasContext | null>;
  /** Active Phil workspace mode from the last send (e.g. `grants`) — used for composer shortcuts. */
  activePhilModeKey: string | null;
  /** Latest merged assistant runtime (telemetry / lam client validation on internal builds). */
  assistantRuntime?: unknown;
  /** Omit the elevated Phil chrome header when embedding (e.g. program workspace shell). */
  suppressSurfaceHeaderChrome?: boolean;
  /** Embedded program workspace: threads send `program_workspace` source context for snapshots. */
  programWorkspaceProgramId?: string | null;
  /** Hosting window's nav accent; tints the surface wash (null = brand gold). */
  surfaceAccentHex?: string | null;
  /** Rendered directly above the composer (e.g. the dock's autonomy control). */
  composerTopAccessory?: ReactNode;
};
