import type { DiscoveryNonprofit } from '../types';
import { getExplicitOperatingScale } from './discoveryGeographicScope';

export function isGlobalViewingOnly(nonprofit: DiscoveryNonprofit): boolean {
  return getExplicitOperatingScale(nonprofit) === 'global';
}
