import type { AssistantActionHandler } from '../assistantActionsTypes';
import { campaignHandlers } from './handlers/campaigns';
import { donorHandlers } from './handlers/donors';
import { eventHandlers } from './handlers/events';
import { financeBillsHandlers } from './handlers/financeBills';
import { financialHandlers } from './handlers/financials';
import { grantHandlers } from './handlers/grants';
import { letterHandlers } from './handlers/letters';
import { mailerHandlers } from './handlers/mailers';
import { memberTaskHandlers } from './handlers/memberTasks';
import { programHandlers } from './handlers/programs';
import { stewardshipHandlers } from './handlers/stewardship';
import { teamHandlers } from './handlers/team';
import { volunteerHandlers } from './handlers/volunteers';

export const ACTION_HANDLERS: Record<string, AssistantActionHandler> = {
  ...eventHandlers,
  ...donorHandlers,
  ...grantHandlers,
  ...campaignHandlers,
  ...financialHandlers,
  ...financeBillsHandlers,
  ...teamHandlers,
  ...memberTaskHandlers,
  ...programHandlers,
  ...volunteerHandlers,
  ...letterHandlers,
  ...stewardshipHandlers,
  ...mailerHandlers,
};
