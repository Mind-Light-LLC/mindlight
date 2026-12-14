/**
 * @module features/status — the public platform status page at /status.
 */
export { default as StatusPage, StatusPage as PlatformStatusPage } from './StatusPage';
export { useStatusSnapshot } from './hooks/useStatusSnapshot';
export type { StatusSnapshotState } from './hooks/useStatusSnapshot';
export {
  overallStatus,
  overallHeadline,
  uptimeSeries,
  windowUptime,
  formatUptime,
  STATUS_TONE,
} from './statusModel';
export type { UptimeCell, StatusTone } from './statusModel';
export { statusPublicApi } from '@api/domains/statusPublic';
export type {
  StatusSnapshot,
  StatusComponent,
  StatusCheck,
  StatusIncident,
  StatusUptimeDay,
  ComponentStatus,
} from '@api/domains/statusPublic';
