import {
  buildProgramSpineFromRow,
  bumpSpineRevision,
  type ProgramSpineV1,
} from '../../../lib/programSpineV1';
import { defaultSectionsForArtifactType, type ProgramArtifactType } from './programArtifactTypes';

export { buildProgramSpineFromRow, bumpSpineRevision };
export type { ProgramSpineV1 };

export function seedArtifactContentFromSpine(
  artifactType: ProgramArtifactType,
  spine: ProgramSpineV1,
): { title: string; content: { sections: ReturnType<typeof defaultSectionsForArtifactType> } } {
  const name = spine.profile.name;
  const sections = defaultSectionsForArtifactType(artifactType, name).map((s) => {
    if (artifactType === 'program_page' && s.id === 'overview') {
      return {
        ...s,
        bodyMarkdown: [
          `## ${name}`,
          spine.profile.tagline ? `\n${spine.profile.tagline}` : '',
          spine.profile.population ? `\n\n**Who we serve:** ${spine.profile.population}` : '',
          spine.profile.problemStatement
            ? `\n\n**Problem:** ${spine.profile.problemStatement}`
            : '',
        ]
          .filter(Boolean)
          .join(''),
      };
    }
    if (artifactType === 'program_page' && s.id === 'impact') {
      const kpiBlock = spine.outcomes.kpis
        .map((k) => `- **${k.metric}:** target ${k.target ?? 'TBD'}`)
        .join('\n');
      return {
        ...s,
        bodyMarkdown: [
          `**Beneficiaries served:** ${spine.beneficiaries.servedCount.toLocaleString()}`,
          kpiBlock ? `\n\n**Key outcomes:**\n${kpiBlock}` : '',
        ].join(''),
      };
    }
    if (artifactType === 'donor_update' && s.id === 'progress') {
      return {
        ...s,
        bodyMarkdown: [
          `This period we served **${spine.beneficiaries.servedCount.toLocaleString()}** people through ${name}.`,
          spine.budget.total > 0
            ? `\n\nProgram budget: **$${spine.budget.total.toLocaleString()}** ${spine.budget.currency}.`
            : '',
        ].join(''),
      };
    }
    if (artifactType === 'grant_report' && s.id === 'outcomes') {
      const kpiBlock = spine.outcomes.kpis
        .map((k) => `- ${k.metric}: ${k.current ?? '—'} / target ${k.target ?? 'TBD'}`)
        .join('\n');
      return { ...s, bodyMarkdown: kpiBlock || '_Add outcome metrics._' };
    }
    if (artifactType === 'grant_report' && s.id === 'budget') {
      const lines = spine.budget.lines
        .map((l) => `- ${l.category}: $${l.amount.toLocaleString()}`)
        .join('\n');
      return {
        ...s,
        bodyMarkdown: lines
          ? `**Total:** $${spine.budget.total.toLocaleString()}\n\n${lines}`
          : `_Budget total: $${spine.budget.total.toLocaleString()}_`,
      };
    }
    if (artifactType === 'impact_report' && s.id === 'outcomes') {
      const kpiBlock = spine.outcomes.kpis.map((k) => `- ${k.metric}`).join('\n');
      return { ...s, bodyMarkdown: kpiBlock || '_Outcomes pending._' };
    }
    if (artifactType === 'outcomes_scorecard' && s.id === 'scorecard') {
      const rows = spine.outcomes.kpis
        .map(
          (k) =>
            `| ${k.metric} | ${k.current ?? '—'} | ${k.target ?? 'TBD'} | ${k.target_date ?? '—'} |`,
        )
        .join('\n');
      return {
        ...s,
        bodyMarkdown: rows
          ? `| Metric | Current | Target | By |\n| --- | --- | --- | --- |\n${rows}`
          : '_No KPIs on file yet._',
      };
    }
    return s;
  });

  return {
    title: `${artifactTypeLabel(artifactType)} — ${name}`,
    content: { sections },
  };
}

function artifactTypeLabel(type: ProgramArtifactType): string {
  const labels: Record<string, string> = {
    program_page: 'Program page',
    donor_update: 'Donor update',
    grant_report: 'Grant report',
    impact_report: 'Impact report',
    outcomes_scorecard: 'Outcomes scorecard',
  };
  return labels[type] ?? type;
}
