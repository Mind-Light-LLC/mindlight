export interface CampaignUserPermissions {
  canEditCampaigns?: boolean;
  canDeleteCampaigns?: boolean;
  canArchiveCampaigns?: boolean;
}

export interface Campaign {
  name?: string;
  description?: string;
  status?: string;
  raised?: number;
  goal?: number;
  donorCount?: number;
  grantCount?: number;
  daysLeft?: number;
  [key: string]: unknown;
}

export interface CampaignCardProps {
  campaign?: Campaign;
  onEdit?: (campaign?: Campaign) => void;
  onViewGrants?: (campaign?: Campaign) => void;
  onDelete?: (campaign?: Campaign) => void;
  onArchive?: (campaign?: Campaign) => void;
  onOpenDocument?: (campaign?: Campaign) => void;
  userPermissions?: CampaignUserPermissions;
}
