/**
 * The Audit log card, in the Grants gallery (pages.md `audit`, fixed at 1x1).
 * Declares the `feed` closed stencil and the `dossier-split` expanded stencil.
 */
import { ScrollText } from 'lucide-react';
import { defineCard, tabDoor } from '@features/widgets';
import type { CardModule, CardState, FeedModel, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useAuditExpandedModel } from './auditExpanded';
import { auditFace, auditModel, cardStateOf } from './faceModels';
import { useGrantAuditRead } from './libraryReads';

export const auditDefinition = defineCard({
  key: 'audit',
  title: 'Audit log',
  page: 'grants',
  group: 'grants',
  size: 'fixed',
});

function useAuditState(): CardState {
  const data = useGrantsPageData();
  const audit = useGrantAuditRead(data.nonprofitId);
  return cardStateOf(
    auditFace({ state: audit.state, events: audit.events, applications: data.applications }),
    audit.retry,
    {
      title: 'No grant audit yet',
      message: 'Grant audit events, who did them and when, show up here.',
      action: tabDoor('grants', 'Open Grants'),
    },
  );
}

function useAuditFeed(view: StencilView): FeedModel {
  const data = useGrantsPageData();
  const audit = useGrantAuditRead(data.nonprofitId);
  return auditModel(
    { state: audit.state, events: audit.events, applications: data.applications },
    view,
  );
}

export const auditCard: CardModule = {
  card: auditDefinition,
  icon: ScrollText,
  popup: {
    size: 'wide',
    sentence: 'Every recorded grant action, who took it, and when.',
    source: 'From the organization grant audit log.',
  },
  useCardState: useAuditState,
  stencil: { kind: 'feed', useModel: useAuditFeed },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useAuditExpandedModel },
};
