import { PhilCitationPill, PhilCitationRow } from '../PhilCitationPill';
import { dispatchDashboardTabNavigation } from '../../runtime/philUiActionBus';
import { usePhilCitationNames } from '../../citations/PhilCitationNamesContext';
import { extractCitationUrl, groupCitationsByKind } from './citationGrouping';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';

/**
 * Slice A: inline citation chips rendered directly beneath a Phil answer.
 *
 * The envelope already carries `evidence.citations`, mapped onto the message as
 * `sourceCitations` by `mapPhilCitationsToSourceCitations`. Until now they
 * only appeared inside the collapsed "Show details" disclosure. This surfaces
 * them at the answer so a user can verify any cited claim in one tap.
 *
 * Each pill reuses `PhilCitationPill` (source-class color + label). A pill with
 * a workspace tab navigates there via the `navigate_mode` primitive; a pill with
 * no tab (a RAG chunk or the user's own words) renders non-interactive rather
 * than going nowhere. The research finding this implements: citations must state
 * their source, not appear as bare numbers.
 *
 * ONE CHIP PER KIND, counted (2026-08-04). `labelForCitation` names the citation
 * KIND, so a turn that read four programs used to render four identical
 * "Program" chips pointing at the same tab: a row that repeated one word four
 * times and added nothing to the answer above it. `groupCitationsByKind`
 * collapses them into "4 programs". Since 2026-11-13 the row leads with a quiet
 * "From" (it replaced the provenance shield), and each chip is named as well as
 * the payload allows and dotted in its workspace area's colour.
 */

export interface PhilInlineCitationsProps {
  citations?: PhilSourceCitation[];
}

export function PhilInlineCitations({ citations }: PhilInlineCitationsProps) {
  const names = usePhilCitationNames();
  const groups = groupCitationsByKind(citations, names);
  if (groups.length === 0) return null;

  return (
    <PhilCitationRow data-testid="phil-inline-citations">
      {groups.map((group) => (
        <PhilCitationPill
          key={`${group.kind}:${group.lead.citationId}`}
          citationId={group.lead.citationId}
          label={group.label}
          url={extractCitationUrl(group.lead)}
          sourceClass={group.lead.sourceClass ?? null}
          tone={group.tone}
          onActivate={
            group.navTarget
              ? () => dispatchDashboardTabNavigation(group.navTarget!, `Open ${group.label}`)
              : undefined
          }
        />
      ))}
    </PhilCitationRow>
  );
}
