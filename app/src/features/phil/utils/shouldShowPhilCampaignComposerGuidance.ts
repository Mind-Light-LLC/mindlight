import type {
  CampaignLaunchDraft,
  PhilCanvasContext,
  PhilIntakeFormV1,
  PhilMessage,
} from '../types';

type CampaignCanvasSlice = {
  intakeForm: PhilIntakeFormV1 | null;
  campaignDraft: CampaignLaunchDraft | null;
};

/** True when fundraiser campaign intake/plan context is active — composer shows a grounding hint above the textarea. */
export function shouldShowPhilCampaignComposerGuidance(args: {
  readOnlySharedThread: boolean;
  canvasState: CampaignCanvasSlice;
  canvasContext: PhilCanvasContext;
  messages: PhilMessage[];
  activePhilModeKey?: string | null;
  programWorkspaceProgramId?: string | null;
}): boolean {
  if (args.readOnlySharedThread) return false;

  if (args.canvasState.intakeForm?.domainKey === 'campaign') return true;
  if (args.canvasState.campaignDraft != null) return true;
  if (args.canvasContext.activeCampaignId) return true;

  const progId =
    typeof args.programWorkspaceProgramId === 'string' ? args.programWorkspaceProgramId.trim() : '';
  const modeKey = typeof args.activePhilModeKey === 'string' ? args.activePhilModeKey.trim() : '';
  if (progId && modeKey === 'campaigns') return true;

  return false;
}
