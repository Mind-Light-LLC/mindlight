/**
 * Templates (`templates`, from the gallery): what its face shows at each size. The catalog
 * is static seed content with no organization or personal data, so the card is ready even
 * when an organization has created no programs yet, and its summary face shows the count
 * and line alone. Pure.
 */
import type { SetupModel, StencilView } from '@features/widgets';
import {
  PROGRAM_TEMPLATES,
  TEMPLATE_USE_CASE_LABELS,
  type ProgramTemplate,
} from '../../../templates';
import type { ProgramsPageData } from '../../data/programsPageData';
import {
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '../faceModel';

export const TEMPLATES_LINE = 'Prebuilt program shapes you can edit before saving.';

export interface TemplatesRow {
  templateId: string;
  name: string;
  detail: string;
}

export interface TemplatesReady {
  figure: FaceFigure;
  line: string;
  rows: TemplatesRow[];
  hiddenCount: number;
}

export type TemplatesFace = FaceModel<TemplatesReady>;

export type TemplatesFaceInput = Pick<ProgramsPageData, 'reads'> & {
  /** Override for tests; defaults to the curated template catalog. */
  templates?: readonly ProgramTemplate[];
};

/** How many template shapes each size names. 1x1 shows the count and its line alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };

function toRow(template: ProgramTemplate): TemplatesRow {
  const useCase = TEMPLATE_USE_CASE_LABELS[template.useCase]?.toLowerCase() ?? template.useCase;
  return {
    templateId: template.id,
    name: template.title,
    detail: `${template.frequency}, ${useCase}`,
  };
}

/** The Templates face: how many prebuilt shapes are ready to start from, and sample shapes as it grows. */
export function templatesFace(input: TemplatesFaceInput, size: FaceSize = '1x1'): TemplatesFace {
  const notReady = readNotReady(input.reads.programs, 'Could not load your programs.');
  if (notReady) return notReady;
  const templates = input.templates ?? PROGRAM_TEMPLATES;
  if (templates.length === 0) return { state: 'empty', sentence: 'No templates available.' };
  const rows = templates.slice(0, ROWS[size]).map(toRow);
  return {
    state: 'ready',
    figure: { value: templates.length, unit: plural(templates.length, 'template', 'templates') },
    line: TEMPLATES_LINE,
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : templates.length - rows.length,
  };
}

/** Stencil setup model for Templates (`templates`). */
export function templatesSetupModel(
  input: TemplatesFaceInput,
  view: Pick<StencilView, 'visibility'>,
  startRun: () => void,
): SetupModel {
  const face = templatesFace(input, '1x1');
  const templates = input.templates ?? PROGRAM_TEMPLATES;
  const title =
    face.state === 'ready'
      ? `${countText(face.figure.value)} ${face.figure.unit}`
      : 'Program templates';
  const steps =
    view.visibility === 'summary' || face.state !== 'ready'
      ? undefined
      : templates.slice(0, 3).map((template) => ({
          label: `${template.title} (${template.frequency})`,
          done: false,
        }));
  return {
    title,
    message: TEMPLATES_LINE,
    start: { label: 'Start a program', run: startRun },
    ...(steps ? { steps } : {}),
  };
}
