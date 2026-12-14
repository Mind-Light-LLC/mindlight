import { grantMilestonesApi } from '@api';

import type { MilestoneSeed } from '../../intake/buildWorkspaceFromExtract';

/** Mirror NOFO scaffold milestones into grant_application_milestones for the Gantt timeline. */
export async function syncNofoTimelineMilestones(params: {
  applicationId: string;
  nonprofitId: string;
  milestones: MilestoneSeed[];
}): Promise<void> {
  const { applicationId, nonprofitId, milestones } = params;
  if (milestones.length === 0) return;

  const existing = await grantMilestonesApi.listForApplication(applicationId);
  if (existing.data.length > 0) return;

  for (const [index, milestone] of milestones.entries()) {
    const { error } = await grantMilestonesApi.create({
      nonprofit_id: nonprofitId,
      application_id: applicationId,
      title: milestone.title,
      description: milestone.source_context,
      due_date: milestone.due_date,
      sort_order: milestone.order_index ?? index,
    });
    if (error) {
      console.warn('[syncNofoTimelineMilestones] create failed:', error.message);
    }
  }
}
