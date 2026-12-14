import type { ToolkitType } from './types';

export const TOOLKIT_TABLE_BY_TYPE: Record<ToolkitType, string> = {
  social: 'nonprofit_social_outreach',
  media: 'nonprofit_media_center',
  strategy: 'nonprofit_strategy',
  board: 'nonprofit_board',
  grants: 'nonprofit_grants',
  outputs: 'nonprofit_outputs',
  volunteers: 'volunteer_logs',
};

export const TOOLKIT_MODAL_TITLE: Record<ToolkitType, string> = {
  social: 'SOCIAL MEDIA POSTS',
  media: 'MEDIA & PRESS',
  strategy: 'GOALS & STRATEGY',
  board: 'BOARD MEMBERS',
  grants: 'GRANTS & FUNDING',
  outputs: 'IMPACT METRICS',
  volunteers: 'VOLUNTEER LOGS',
};
