/**
 * Verification, Go live, and Organization record card modules (`verification`, `go-live`,
 * `organization`) for the Compliance V8 card page.
 */
import { Building2, Globe, ShieldCheck } from 'lucide-react';
import * as W from '@features/widgets';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import { useGoLiveExpandedModel } from './goLiveExpandedModel';
import { goLiveChecklistModel, goLiveSummary, type GoLiveSummary } from './goLiveFace';
import {
  SETTINGS_ORG_PROFILE_TAB,
  useOrganizationExpandedModel,
} from './organizationExpandedModel';
import { organizationChecklistModel, organizationFace } from './organizationFace';
import * as P from './postureCards';
import { useVerificationExpandedModel } from './verificationExpandedModel';
import { verificationChecklistModel, verificationFace } from './verificationFace';

export { goLiveChecklistModel, goLiveSummary, SETTINGS_ORG_PROFILE_TAB, type GoLiveSummary };

export const VERIFICATION_CARD: W.CardModule = {
  card: P.complianceCard('verification', 'Verification', [P.S1, P.S2X1, P.S2X2], P.S1),
  icon: ShieldCheck,
  popup: {
    size: 'wide',
    sentence:
      'Confirm your identity and 501(c)(3) standing to unlock map publishing and donations.',
    source: 'From verified contact credentials and IRS Business Master File records.',
  },
  useCardState: () => {
    const d = useCompliancePageData();
    return P.faceToCardState(verificationFace(d), d.retry);
  },
  stencil: {
    kind: 'checklist',
    useModel: (view: W.StencilView) => verificationChecklistModel(useCompliancePageData(), view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'wide',
    useModel: useVerificationExpandedModel,
  },
};

export const GO_LIVE_CARD: W.CardModule = {
  card: P.complianceCard('go-live', 'Go live', [P.S1, P.S2X1, P.S2X2], P.S1),
  icon: Globe,
  popup: {
    size: 'wide',
    sentence: 'Switch public map visibility and online donations on once verification is done.',
    source: 'From verification standing, public map listing, and Stripe Connect.',
  },
  useCardState: () => {
    const d = useCompliancePageData();
    if (!d.nonprofitId) {
      return W.emptyCardState({
        title: 'No organization open',
        message: 'Go-live gates show up here once an organization is open.',
        action: W.settingsDoor('workspace', 'Choose an organization'),
      });
    }
    return { status: 'ready' };
  },
  stencil: {
    kind: 'checklist',
    useModel: (view: W.StencilView) => goLiveChecklistModel(useCompliancePageData(), view),
  },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: useGoLiveExpandedModel,
  },
};

export const ORGANIZATION_CARD: W.CardModule = {
  card: P.complianceCard('organization', 'Organization record', [P.S1, P.S2X1, P.S2X2], P.S2X1),
  icon: Building2,
  popup: {
    size: 'lg',
    sentence: 'Core legal, tax, sector, and founding assertions on your organization record.',
    source: 'From recorded assertions and public registry sources.',
  },
  useCardState: () => {
    const d = useCompliancePageData();
    return P.faceToCardState(organizationFace(d), d.retry);
  },
  stencil: {
    kind: 'checklist',
    useModel: (view: W.StencilView) => organizationChecklistModel(useCompliancePageData(), view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'wide',
    useModel: useOrganizationExpandedModel,
  },
};
