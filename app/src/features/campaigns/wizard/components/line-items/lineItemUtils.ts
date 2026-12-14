import { LINE_ITEM_CATEGORIES, SUGGESTED_TEMPLATES } from './lineItemCatalog';
import type { CampaignLineItem, LineItemBudget } from './types';

export function formatLineItemCurrency(value: number): string {
  if (!value && value !== 0) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function createEmptyLineItem(): CampaignLineItem {
  return {
    id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    description: '',
    unitCost: '',
    quantity: 1,
    category: 'supplies',
    categoryOther: '',
    priority: 'normal',
  };
}

export function createSuggestedLineItems(campaignType?: string): CampaignLineItem[] {
  const template = SUGGESTED_TEMPLATES[campaignType || 'default'] || SUGGESTED_TEMPLATES.default;
  return template.map((item) => ({
    ...createEmptyLineItem(),
    ...item,
  }));
}

export function getLineItemTotal(item: CampaignLineItem): number {
  const cost = Number.parseFloat(String(item.unitCost)) || 0;
  const quantity = Number.parseInt(String(item.quantity), 10) || 0;
  return cost * quantity;
}

export function calculateLineItemBudget(
  items: CampaignLineItem[],
  campaignGoalInput: string | number | undefined,
): LineItemBudget {
  const totalBudget = items.reduce((sum, item) => sum + getLineItemTotal(item), 0);
  const campaignGoal = Number.parseFloat(String(campaignGoalInput || 0)) || 0;
  const budgetPercentage = campaignGoal > 0 ? Math.round((totalBudget / campaignGoal) * 100) : 0;
  const criticalTotal = items
    .filter((item) => item.priority === 'critical')
    .reduce((sum, item) => sum + getLineItemTotal(item), 0);

  const categoryBreakdown = LINE_ITEM_CATEGORIES.map((category) => {
    const categoryItems = items.filter((item) => item.category === category.id);
    const categoryTotal = categoryItems.reduce((sum, item) => sum + getLineItemTotal(item), 0);
    return { ...category, total: categoryTotal, count: categoryItems.length };
  }).filter((category) => category.count > 0);

  return {
    totalBudget,
    campaignGoal,
    budgetPercentage,
    criticalTotal,
    categoryBreakdown,
  };
}
