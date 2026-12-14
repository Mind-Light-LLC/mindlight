import type { LucideIcon } from 'lucide-react';

export type CampaignLineItem = {
  id: string;
  name: string;
  description: string;
  unitCost: string | number;
  quantity: string | number;
  category: string;
  categoryOther: string;
  priority: string;
};

export type CampaignLineItemsFormData = Record<string, unknown> & {
  lineItems?: CampaignLineItem[];
  campaignType?: string;
  goal?: string | number;
};

export type LineItemCategory = {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
};

export type LineItemPriority = {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
};

export type LineItemBudget = {
  totalBudget: number;
  campaignGoal: number;
  budgetPercentage: number;
  criticalTotal: number;
  categoryBreakdown: Array<LineItemCategory & { total: number; count: number }>;
};

export type UpdateLineItem = (id: string, field: keyof CampaignLineItem, value: string) => void;
