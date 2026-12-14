/**
 * Pure expanded model builder and draft/charter helpers for Templates (`templates`,
 * creator-studio). Applying a template always produces a `ProgramDraftPayload` via
 * `templateToDraft` for the human Blueprint sheet (`data.bodies.doors.onCreate(draft)`),
 * never creating a program directly without human review.
 */
import {
  clampStencilText,
  type CreatorStudioModel,
  type ExpandedAction,
  type ExpandedStencilHandlers,
} from '@features/widgets';
import type { ProgramDraftPayload } from '../../../blueprint/programDraftContract';
import { templateToDraft } from '../../../blueprint/templateToDraft';
import { PROGRAM_TEMPLATES } from '../../../templates';
import type { ProgramsPageData } from '../../data/programsPageData';
import { countOf, programsReadState } from '../expandedModelState';
import { PROGRAMS_TEAL_HEX, launchProgramsSidePortal } from '../funding/programsPortalDraft';
import {
  BLUEPRINT_CADENCES,
  BLUEPRINT_OPTIONS,
  type BlueprintOption,
} from './templatesBlueprintCatalog';

export interface TemplatesExpandedInput {
  data: ProgramsPageData;
  visibility: 'full' | 'summary';
  selectedBlueprintId: string;
  cadence: string;
  atLimit: boolean;
  handlers: ExpandedStencilHandlers;
}

/** Finds the selected blueprint option, falling back to the first catalog entry. */
export function resolveBlueprintOption(selectedId: string): BlueprintOption {
  return BLUEPRINT_OPTIONS.find((item) => item.id === selectedId) ?? BLUEPRINT_OPTIONS[0];
}

/** Builds a `ProgramDraftPayload` via `templateToDraft` for the human Blueprint sheet. */
export function resolveTemplateDraft(
  blueprint: BlueprintOption,
  cadence: string,
): ProgramDraftPayload {
  const match =
    PROGRAM_TEMPLATES.find((item) => item.id === blueprint.catalogTemplateId) ??
    PROGRAM_TEMPLATES[0];
  return templateToDraft({
    ...match,
    suggestedName: blueprint.defaultName,
    frequency: cadence,
    deliveryPhases: [...blueprint.milestones],
    outcomes: blueprint.kpis.map((kpi) => ({ ...kpi })),
  });
}

/** Streams a grounded Program Launch Charter into the Side Portal. */
export function launchTemplateCharter(
  blueprint: BlueprintOption,
  cadence: string,
  collapse?: () => void,
): void {
  launchProgramsSidePortal(
    {
      id: `program-launch-charter-${blueprint.id}`,
      kind: 'donor_brief',
      artifactKind: 'program-story',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Program Blueprint Charter',
      bodyLabel: 'Program Launch Charter',
      title: `Program Launch Charter: ${blueprint.defaultName}`,
      audienceLabel: 'Leadership, Staff and Founding Funders',
      subject: `Program Launch Charter: ${blueprint.defaultName} (${blueprint.label})`,
      fallbackBody: [
        `Program Launch Charter: ${blueprint.defaultName}`,
        `Operating Model: ${blueprint.label} (${cadence})`,
        `Summary: ${blueprint.summary}`,
        '',
        'Selected Outcome KPIs:',
        ...blueprint.kpis.map((k) => `- ${k.metric}: target ${k.target}`),
        '',
        'Intake and Delivery Milestones:',
        ...blueprint.milestones.map((m, idx) => `${idx + 1}. ${m}`),
      ].join('\n'),
      prompt: `Write a concise, grounded Program Launch Charter for "${blueprint.defaultName}" built from the ${blueprint.label} blueprint (${cadence}).`,
      citations: [
        `Blueprint selected: ${blueprint.label} (${cadence}, category: ${blueprint.category})`,
        ...blueprint.kpis.map((k) => `Target KPI: ${k.metric} (${k.target})`),
      ],
      autoStream: true,
    },
    collapse,
  );
}

/** Builds the `creator-studio` model for `templatesCard`. */
export function buildTemplatesExpandedModel(input: TemplatesExpandedInput): CreatorStudioModel {
  const { data, visibility, selectedBlueprintId, cadence, atLimit, handlers } = input;
  const read = programsReadState(data);
  const zeroLine = 'No templates available in the catalog right now.';

  if (read.loading || read.error || BLUEPRINT_OPTIONS.length === 0) {
    return {
      ...read,
      zeroLine,
      fields: [],
      preview: { tag: 'Templates', title: 'Program templates', subtitle: zeroLine, facts: [] },
      actions: [],
      handlers,
    };
  }

  const blueprint = resolveBlueprintOption(selectedBlueprintId);
  const headline = String(PROGRAM_TEMPLATES.length);
  const statusPill = clampStencilText(countOf(BLUEPRINT_OPTIONS.length, 'blueprint'), 'chip');

  if (visibility === 'summary') {
    return {
      headline,
      statusPill,
      zeroLine,
      fields: [
        {
          id: 'catalog',
          label: clampStencilText('Template catalog', 'eyebrow'),
          options: [{ id: 'summary', label: clampStencilText('Catalog summary', 'chip') }],
          activeId: 'summary',
        },
      ],
      preview: {
        tag: clampStencilText('Summary', 'chip'),
        title: clampStencilText(countOf(PROGRAM_TEMPLATES.length, 'program template'), 'rowTitle'),
        subtitle: clampStencilText(
          'Prebuilt program shapes ready to review and edit in the program sheet.',
          'calloutNote',
        ),
        facts: [
          { label: 'Catalog shapes', value: String(PROGRAM_TEMPLATES.length) },
          { label: 'Curated blueprints', value: String(BLUEPRINT_OPTIONS.length) },
          { label: 'Cadence options', value: String(BLUEPRINT_CADENCES.length) },
        ],
      },
      actions: [],
      handlers,
    };
  }

  const hasDoors = Boolean(data.bodies?.doors);
  const topKpi = blueprint.kpis[0];
  const actions: ExpandedAction[] = [
    {
      id: 'apply-template',
      label: clampStencilText(atLimit ? 'Program limit reached' : 'Open program sheet', 'cta'),
      tone: 'primary',
      disabled: atLimit || !hasDoors,
    },
    {
      id: 'start-blank',
      label: clampStencilText('Start blank', 'cta'),
      tone: 'outline',
      disabled: atLimit || !hasDoors,
    },
    {
      id: 'stream-charter',
      label: clampStencilText('Draft launch charter', 'cta'),
      tone: 'quiet',
    },
  ];

  return {
    headline,
    statusPill,
    zeroLine,
    fields: [
      {
        id: 'blueprint',
        label: clampStencilText('Blueprint', 'eyebrow'),
        options: BLUEPRINT_OPTIONS.map((opt) => ({
          id: opt.id,
          label: clampStencilText(opt.label, 'chip'),
        })),
        activeId: blueprint.id,
      },
      {
        id: 'cadence',
        label: clampStencilText('Delivery cadence', 'eyebrow'),
        options: BLUEPRINT_CADENCES.map((item) => ({
          id: item,
          label: clampStencilText(item, 'chip'),
        })),
        activeId: cadence,
      },
    ],
    preview: {
      tag: clampStencilText(blueprint.category, 'chip'),
      title: clampStencilText(blueprint.defaultName, 'rowTitle'),
      subtitle: clampStencilText(blueprint.summary, 'calloutNote'),
      facts: [
        { label: 'Cadence', value: clampStencilText(cadence, 'chip') },
        { label: 'Outcome KPIs', value: countOf(blueprint.kpis.length, 'target') },
        { label: 'Milestones', value: countOf(blueprint.milestones.length, 'step') },
        ...(topKpi
          ? [
              {
                label: 'Primary KPI',
                value: clampStencilText(`${topKpi.metric} (${topKpi.target})`, 'rowTitle'),
              },
            ]
          : []),
      ],
    },
    actions,
    handlers,
  };
}
