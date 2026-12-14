/**
 * What is left of the wizard's form helpers after creation moved to the
 * Blueprint sheet.
 *
 * `createDefaultForm` and `buildFormData` built the wizard's camelCase form
 * shape; `campaignDraftContract` owns that now, with validation attached.
 * `mapNeedToLineItem` stayed: it is the read direction, turning a
 * `campaign_needs` row into the line-item shape the editor renders, and the
 * sheet still loads those when editing an existing campaign.
 */
export const mapNeedToLineItem = (need) => ({
  id: need.id,
  name: need.item_name || '',
  description: need.description || '',
  unitCost: need.item_unit_cost?.toString?.() ?? `${need.item_unit_cost || ''}`,
  quantity: need.quantity_needed ?? 1,
  category: need.category || 'other',
  categoryOther: need.category_other || '',
  priority: need.priority || 'normal',
});
