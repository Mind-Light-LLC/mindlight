import api from '@api/client';
import { teamApi } from '../../team';
import { intelligenceApi } from '../../intelligence';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const orgPeopleEdits = () => import('./orgPeopleEdits');

export const teamHandlers: Record<string, AssistantActionHandler> = {
  'team-list': async (_payload, nonprofitId) => {
    const result = await teamApi.list(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve team data.' };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('team'), isEmpty: true };
    }
    const summary = items
      .slice(0, 8)
      .map((m) => `- **${m.full_name || 'Unnamed'}** (${m.role || 'staff'})`)
      .join('\n');
    return {
      success: true,
      data: items,
      message: `**${items.length}** team members:\n${summary}`,
    };
  },

  'team-chart': async (_payload, nonprofitId) => {
    const [teamResult, runtimeResult, insightsResult, npResult] = await Promise.all([
      teamApi.list(nonprofitId),
      intelligenceApi.loadOperationalOrg(nonprofitId),
      intelligenceApi.getOrgInsights(nonprofitId),
      api.get('nonprofits', nonprofitId, {
        select: 'org_chart',
      }),
    ]);
    const members = teamResult.data || [];
    const orgChart = npResult.data?.org_chart || { nodes: [], connections: [] };
    const runtime = runtimeResult.data || {
      positions: [],
      assignments: [],
      capabilityRoutes: [],
      reportingLines: [],
    };
    const insights = insightsResult.data || {
      uncoveredCapabilities: [],
      missingBackups: [],
      vacantCriticalSeats: [],
      singlePointsOfFailure: [],
      overloadedLeaders: [],
    };
    const chartNodes = runtime.positions.length > 0 ? runtime.positions : orgChart.nodes || [];

    if (members.length === 0) {
      return {
        success: true,
        data: { members: 0, chartNodes: 0 },
        message: `Your team roster is empty right now, so there is nothing to map on the org live map yet.\n\n**Here is what I recommend:**\n1. Start by adding yourself as the first team member (you are likely the founder or ED)\n2. Then invite any co-founders, board members, or volunteers\n3. Once you have at least 2-3 people, open **Team → Org live map** to build structure together\n\nWant me to help you add your first team member?`,
        isEmpty: true,
      };
    }

    if (members.length === 1) {
      const solo = members[0];
      return {
        success: true,
        data: { members: 1, member: solo, chartNodes: chartNodes.length },
        message: `Right now your team has just **${solo.full_name || 'one person'}** (${solo.role || 'staff'}). The org live map works best once you have a few more people.\n\n**Suggested next steps:**\n1. Invite additional team members, volunteers, or board members\n2. Define roles clearly (Executive Director, Program Manager, etc.)\n3. Once you have 2+ people, open **Team → Org live map** to map reporting lines\n\nWould you like to invite someone to your team now?`,
        isEmpty: true,
      };
    }

    if (chartNodes.length === 0) {
      const names = members
        .slice(0, 5)
        .map((m) => `- **${m.full_name || 'Unnamed'}** (${m.role || 'staff'})`)
        .join('\n');
      return {
        success: true,
        data: { members: members.length, chartNodes: 0 },
        message: `You have **${members.length} team members** but the operational org map has not been set up yet.\n\nYour current team:\n${names}${members.length > 5 ? `\n- ...and ${members.length - 5} more` : ''}\n\n**To build it:**\n1. Open **Team → Org live map**\n2. Place team members into seats\n3. Connect reporting lines between roles\n\nWant me to suggest an org structure based on your current team roles?`,
      };
    }

    const assignedNodes = chartNodes.filter((n: { memberId?: string }) => n.memberId);
    return {
      success: true,
      data: {
        members: members.length,
        chartNodes: chartNodes.length,
        assigned: runtime.assignments?.length || assignedNodes.length,
        capabilityRoutes: runtime.capabilityRoutes?.length || 0,
      },
      message: `Your org structure now has **${chartNodes.length} operational seats**, **${runtime.capabilityRoutes?.length || 0} capability routes**, and **${runtime.assignments?.length || assignedNodes.length}** filled assignments.\n\n${
        insights.uncoveredCapabilities?.length
          ? `There are **${insights.uncoveredCapabilities.length} uncovered responsibilities** that still need an owner.`
          : 'Every mapped responsibility currently has an owner route.'
      }\n${
        insights.singlePointsOfFailure?.length
          ? `I also see **${insights.singlePointsOfFailure.length} single points of failure** where one person owns a critical capability without backup.`
          : 'No critical single points of failure are showing in the current map.'
      }`,
    };
  },

  'team-invite': async (payload, nonprofitId) => {
    if (!payload.email) {
      return {
        success: false,
        data: null,
        message: "I need an email address to send the invitation. What's their email?",
      };
    }
    const result = await teamApi.sendInvitation({
      nonprofit_id: nonprofitId,
      email: payload.email,
      role: payload.role || 'staff',
      full_name: payload.name || '',
    });
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not send invitation: ${result.error.message}`
        : `Invitation sent to **${payload.email}**. They'll receive an email to join your team.`,
    };
  },

  // Phil's approved edits and governed exports on the organization and team (run after approval only).
  org_profile_update: async (payload, nonprofitId) =>
    (await orgPeopleEdits()).orgProfileUpdate(payload, nonprofitId),
  org_record_export: async (payload, nonprofitId) =>
    (await orgPeopleEdits()).orgRecordExport(payload, nonprofitId),
  org_identity_compliance_stage: async (payload, nonprofitId) =>
    (await orgPeopleEdits()).orgIdentityComplianceStage(payload, nonprofitId),
  team_member_update: async (payload, nonprofitId) =>
    (await orgPeopleEdits()).teamMemberUpdate(payload, nonprofitId),
};
