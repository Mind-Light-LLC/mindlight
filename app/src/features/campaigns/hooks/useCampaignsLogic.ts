import { useState } from 'react';
import { campaignsApi, impactApi } from '@api';
import useCampaigns from './useCampaigns';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useToast, PERMISSION_MESSAGES } from '@components/ui/Toast';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { getTierLimits } from '@lib/tierLimits';

/** Wizard uses "planning"; DB CHECK allows draft | active | paused | completed | cancelled */
const toDbCampaignStatus = (status) => (!status || status === 'planning' ? 'draft' : status);

const normalizeLineItemForNeed = (item, index) => ({
  item_name: (item?.name || '').trim(),
  description: item?.description?.trim() || null,
  item_unit_cost: parseFloat(item?.unitCost) || 0,
  quantity_needed: Math.max(1, parseInt(item?.quantity, 10) || 1),
  category: item?.category || 'other',
  category_other: item?.category === 'other' ? item?.categoryOther?.trim() || null : null,
  priority: item?.priority || 'normal',
  sort_order: index,
});

export const useCampaignsLogic = (nonprofit, setActiveTab, planType = 'free') => {
  const { campaigns, metrics, loading, error, createCampaign, updateCampaign, refetch } =
    useCampaigns(nonprofit?.id, planType);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  // The active sub-tab is no longer state here: since 2026-09-02 (D1.5b) it
  // lives in `?tab=campaigns:<id>` through useWorkspaceSubTabNavModel in the view.
  const [selectedCampaign, setSelectedCampaign] = useState(null);

  const toast = useToast();
  const confirm = useConfirmDialog();
  const { canCreateCampaigns, canEditCampaigns, canArchiveCampaigns, canDeleteCampaigns } =
    useWorkspace();

  // Permissions
  const userPermissions = {
    canCreateCampaigns: Boolean(canCreateCampaigns),
    canEditCampaigns: Boolean(canEditCampaigns),
    canArchiveCampaigns: Boolean(canArchiveCampaigns),
    canDeleteCampaigns: Boolean(canDeleteCampaigns),
  };

  const syncCampaignNeeds = async (campaignId, lineItems = []) => {
    if (!campaignId) throw new Error('Campaign ID is required to sync campaign needs');
    if (!nonprofit?.id) throw new Error('Nonprofit ID is required to sync campaign needs');

    const { data: existingNeeds, error: existingNeedsError } =
      await impactApi.listCampaignNeeds(campaignId);

    if (existingNeedsError) throw existingNeedsError;

    const existingNeedRows = existingNeeds || [];
    const existingNeedIds = new Set(existingNeedRows.map((need) => need.id));
    const normalizedItems = (lineItems || [])
      .filter((item) => (item?.name || '').trim().length > 0)
      .map((item, index) => ({
        ...normalizeLineItemForNeed(item, index),
        id: existingNeedIds.has(item.id) ? item.id : null,
      }));

    const incomingIds = new Set(normalizedItems.map((item) => item.id).filter(Boolean));
    const needsToDelete = existingNeedRows.filter((need) => !incomingIds.has(need.id));

    for (const item of normalizedItems) {
      const { id, ...needPayload } = item;
      const payload = {
        ...needPayload,
        campaign_id: campaignId,
        nonprofit_id: nonprofit.id,
      };

      if (id) {
        const { error } = await impactApi.updateCampaignNeed(id, payload);
        if (error) throw error;
      } else {
        const { error } = await impactApi.createCampaignNeed(payload);
        if (error) throw error;
      }
    }

    for (const need of needsToDelete) {
      const { error } = await impactApi.deleteCampaignNeed(need.id);
      if (error) throw error;
    }
  };

  const generateSampleCampaign = async () => {
    const sampleData = {
      name: 'Community Center Renovation',
      description:
        'A capital campaign to renovate the historic community center, ensuring it remains a safe and welcoming space for all residents. This project includes structural repairs, accessibility upgrades, and new equipment.',
      goal: 500000,
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString(), // 1 year from now
      status: 'active',
    };

    try {
      const result = await createCampaign({
        name: sampleData.name,
        description: sampleData.description,
        goal: sampleData.goal,
        end_date: sampleData.endDate,
        status: 'active',
      });

      if (result.error === 'LIMIT_REACHED') {
        toast.error(result.message);
        return;
      }

      toast.success('Sample campaign created successfully');
    } catch (err) {
      console.error('Error creating sample campaign:', err);
      toast.error('Failed to create sample campaign');
    }
  };

  const handleSaveCampaign = async (campaignData) => {
    const isEditingExisting = Boolean(
      campaignData.id && !campaignData.id.toString().startsWith('derived-'),
    );

    if (isEditingExisting && !canEditCampaigns) {
      toast.permission(PERMISSION_MESSAGES.editCampaign);
      return undefined;
    }

    if (!isEditingExisting && !canCreateCampaigns) {
      toast.permission(PERMISSION_MESSAGES.createCampaign);
      return undefined;
    }

    try {
      const dbPayload = {
        name: campaignData.name,
        description: campaignData.impactStatement || campaignData.description,
        goal: campaignData.goal,
        start_date: campaignData.startDate || null,
        end_date: campaignData.endDate,
        status: toDbCampaignStatus(campaignData.status),
        campaign_type: campaignData.campaignType,
        impact_statement: campaignData.impactStatement,
        target_audience: campaignData.targetAudience || null,
        donation_tiers: campaignData.donationTiers || [],
        program_id: campaignData.programId || null,
        show_on_map: campaignData.showOnMap || false,
        map_description: campaignData.mapDescription || null,
        campaign_manager_id:
          typeof campaignData.campaignManager === 'object'
            ? campaignData.campaignManager?.id
            : campaignData.campaignManager,
        team_assignments: campaignData.teamAssignments || [],
        checklist: campaignData.checklist || [],
        reporting_frequency: campaignData.reportingFrequency || 'monthly',
        reporting_recipients: campaignData.reportingRecipients || [],
        milestone_reports: campaignData.milestoneReports || [],
        ready_to_launch: campaignData.readyToLaunch || false,
        checklist_progress: campaignData.checklistProgress || 0,
        // A real jsonb column that nothing has ever written. The Blueprint
        // sheet collects why a campaign is being made, and unlike volunteer
        // opportunities this table has somewhere honest to keep it.
        ...(campaignData.creationContext ? { creation_context: campaignData.creationContext } : {}),
      };

      let persistedCampaign = null;

      if (campaignData.id && !campaignData.id.toString().startsWith('derived-')) {
        const result = await updateCampaign(campaignData.id, dbPayload);
        if (result.error) throw new Error(result.error);
        persistedCampaign = result.data || { ...campaignData, id: campaignData.id };
      } else {
        const result = await createCampaign(dbPayload);

        if (result.error) {
          if (result.error === 'LIMIT_REACHED') {
            toast.error('Free tier limit reached. Please upgrade to Pro to create more campaigns.');
          } else {
            toast.error(`Launch failed: ${result.error}`);
          }
          return { success: false, error: result.error };
        }
        persistedCampaign = result.data;
      }

      try {
        await syncCampaignNeeds(
          persistedCampaign?.id || campaignData.id,
          campaignData.lineItems || [],
        );
      } catch (syncErr) {
        console.error('Error syncing campaign needs:', syncErr);
        toast.error(
          'Campaign saved, but campaign needs could not be synced. You can retry from this window or reopen the campaign later.',
        );
        return {
          success: false,
          partial: true,
          campaign: persistedCampaign || { ...campaignData, id: campaignData.id },
        };
      }

      toast.success(
        isEditingExisting
          ? `Campaign "${campaignData.name}" updated`
          : `Campaign "${campaignData.name}" launched`,
      );
      setModalOpen(false);
      setEditingCampaign(null);
      return { success: true, campaign: persistedCampaign };
    } catch (err) {
      console.error('Error saving campaign:', err);
      toast.error('Failed to save campaign');
      return { success: false, error: err?.message || 'Failed to save campaign' };
    }
  };

  const handleEdit = (campaign) => {
    if (!canEditCampaigns) {
      toast.permission(PERMISSION_MESSAGES.editCampaign);
      return;
    }

    setEditingCampaign(campaign);
    setModalOpen(true);
  };

  const handleViewGrants = (_campaign) => {
    setActiveTab('grants');
  };

  const handleArchive = async (campaign) => {
    if (!canArchiveCampaigns) {
      toast.permission(PERMISSION_MESSAGES.archiveCampaign);
      return;
    }

    const confirmed = await confirm({
      title: 'Archive campaign?',
      message: `Archive "${campaign.name}" and move it out of your active campaign list?`,
      confirmLabel: 'Archive Campaign',
      cancelLabel: 'Keep Active',
      variant: 'warning',
    });

    if (!confirmed) return;

    try {
      await updateCampaign(campaign.id, {
        status: 'archived',
        archived_at: new Date().toISOString(),
      });
      toast.success(`Campaign "${campaign.name}" archived`);
    } catch (err) {
      console.error('Error archiving campaign:', err);
      toast.error('Failed to archive campaign');
    }
  };

  const handleDelete = async (campaign) => {
    if (!canDeleteCampaigns) {
      toast.permission(PERMISSION_MESSAGES.deleteCampaign);
      return;
    }

    const confirmed = await confirm({
      title: 'Delete campaign permanently?',
      message: `Delete "${campaign.name}" permanently? This cannot be undone.`,
      confirmLabel: 'Delete Campaign',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      const { error: delError } = await campaignsApi.delete(campaign.id);

      if (delError) throw delError;

      await refetch();
      toast.success(`Campaign "${campaign.name}" deleted`);
    } catch (err) {
      console.error('Error deleting campaign:', err);
      toast.error('Failed to delete campaign');
    }
  };

  const handleNewCampaign = () => {
    if (!canCreateCampaigns) {
      toast.permission(PERMISSION_MESSAGES.createCampaign);
      return;
    }

    const maxCampaigns = getTierLimits(planType).campaigns?.max;
    if (
      typeof maxCampaigns === 'number' &&
      Number.isFinite(maxCampaigns) &&
      campaigns.length >= maxCampaigns
    ) {
      toast.error(
        `Plan limit reached (${maxCampaigns} campaign${maxCampaigns === 1 ? '' : 's'}). Upgrade to Pro for more.`,
      );
      return;
    }
    setEditingCampaign(null);
    setModalOpen(true);
  };

  return {
    campaigns,
    metrics,
    loading,
    error,
    selectedCampaign,
    setSelectedCampaign,
    modalOpen,
    setModalOpen,
    editingCampaign,
    setEditingCampaign,
    handleSaveCampaign,
    handleEdit,
    handleViewGrants,
    handleArchive,
    handleDelete,
    handleNewCampaign,
    generateSampleCampaign,
    userPermissions,
    refetch,
  };
};
