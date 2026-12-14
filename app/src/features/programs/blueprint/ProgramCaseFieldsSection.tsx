import React, { useMemo, useState } from 'react';
import {
  asRecord,
  ComposerSection,
  controlFieldStyle,
  controlHintBlockStyle,
  controlInputStyle,
  controlLabelStyle,
} from '@features/creation-studio';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton } from '@components/ui/glass';
import {
  PROGRAM_CASE_FIELD_KINDS,
  PROGRAM_CASE_VERSION,
  parseProgramCaseV1,
  type ProgramCaseFieldKind,
  type ProgramCaseFieldV1,
  type ProgramCaseServiceV1,
  type ProgramCaseStageV1,
  type ProgramCaseV1,
} from '@lib/programCaseV1';
import type { ProgramDraftPayload } from './programDraftContract';
import { ProgramCaseCatalogFields } from './ProgramCaseCatalogFields';

export interface ProgramCaseFieldsSectionProps {
  draft: ProgramDraftPayload;
  accent: string;
  patch: (_partial: Partial<ProgramDraftPayload>) => void;
}

function toSlug(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function readCurrentCaseConfig(draft: ProgramDraftPayload): ProgramCaseV1 {
  const fromSeed = draft.workspaceConfigSeed?.program_case_v1;
  const fromPass = asRecord(draft.passthrough?.workspace_config)?.program_case_v1;
  const parsed = parseProgramCaseV1(fromSeed ?? fromPass);
  if (parsed.ok && parsed.caseConfig) return parsed.caseConfig;
  return {
    caseVersion: PROGRAM_CASE_VERSION,
    services: [],
    stages: [],
    intakeFields: [],
  };
}

export function ProgramCaseFieldsSection({
  draft,
  accent,
  patch,
}: ProgramCaseFieldsSectionProps): JSX.Element {
  const current = useMemo(() => readCurrentCaseConfig(draft), [draft]);

  const [questionLabel, setQuestionLabel] = useState('');
  const [questionKind, setQuestionKind] = useState<ProgramCaseFieldKind>('text');
  const [questionChoices, setQuestionChoices] = useState('');
  const [questionRequired, setQuestionRequired] = useState(false);

  const [stageLabel, setStageLabel] = useState('');
  const [serviceLabel, setServiceLabel] = useState('');
  const [serviceUnit, setServiceUnit] = useState('session');

  const writeCaseConfig = (next: ProgramCaseV1) => {
    const validated = parseProgramCaseV1(next);
    if (!validated.ok || !validated.caseConfig) return;
    patch({
      workspaceConfigSeed: {
        ...(draft.workspaceConfigSeed ?? {}),
        program_case_v1: validated.caseConfig,
      },
    });
  };

  const handleAddQuestion = () => {
    const id = toSlug(questionLabel);
    if (!id) return;
    const options =
      questionKind === 'select'
        ? questionChoices
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    if (questionKind === 'select' && (!options || options.length === 0)) return;
    const nextField: ProgramCaseFieldV1 = {
      id,
      label: questionLabel.trim(),
      kind: questionKind,
      ...(options ? { options } : {}),
      ...(questionRequired ? { required: true } : {}),
    };
    writeCaseConfig({
      ...current,
      intakeFields: [...current.intakeFields.filter((f) => f.id !== id), nextField],
    });
    setQuestionLabel('');
    setQuestionChoices('');
    setQuestionRequired(false);
  };

  const handleAddStage = () => {
    const id = toSlug(stageLabel);
    if (!id) return;
    const nextStage: ProgramCaseStageV1 = { id, label: stageLabel.trim() };
    writeCaseConfig({
      ...current,
      stages: [...current.stages.filter((s) => s.id !== id), nextStage],
    });
    setStageLabel('');
  };

  const handleAddService = () => {
    const id = toSlug(serviceLabel);
    if (!id || !serviceUnit.trim()) return;
    const nextService: ProgramCaseServiceV1 = {
      id,
      label: serviceLabel.trim(),
      unit: serviceUnit.trim(),
    };
    writeCaseConfig({
      ...current,
      services: [...current.services.filter((s) => s.id !== id), nextService],
    });
    setServiceLabel('');
  };

  const filledCount =
    (current.personNoun ? 1 : 0) +
    current.intakeFields.length +
    current.stages.length +
    current.services.length;

  return (
    <ComposerSection
      label="Intake and services"
      hint="Custom intake questions, stages, and services for this program"
      accent={accent}
      filled={filledCount}
    >
      <div style={controlFieldStyle}>
        <label htmlFor="program-person-noun" style={controlLabelStyle}>
          What you call a person served
        </label>
        <input
          id="program-person-noun"
          type="text"
          value={current.personNoun ?? ''}
          placeholder="participant, survivor, student, household"
          onChange={(e) =>
            writeCaseConfig({
              ...current,
              personNoun: e.target.value.trim() || undefined,
            })
          }
          style={controlInputStyle}
        />
        <span style={controlHintBlockStyle}>
          Every program shares one confidential people spine; these questions customize intake here.
        </span>
      </div>

      <div style={controlFieldStyle}>
        <span style={controlLabelStyle}>Intake questions ({current.intakeFields.length})</span>
        {current.intakeFields.map((f) => (
          <div
            key={f.id}
            style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}
          >
            <span>
              {f.label} ({f.kind}
              {f.required ? ', mandatory' : ''})
            </span>
            <GlassButton
              type="button"
              size="sm"
              tone="clear"
              onClick={() =>
                writeCaseConfig({
                  ...current,
                  intakeFields: current.intakeFields.filter((x) => x.id !== f.id),
                })
              }
            >
              Remove
            </GlassButton>
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.45rem' }}>
          <div>
            <label htmlFor="case-new-question" style={controlLabelStyle}>
              New intake question
            </label>
            <input
              id="case-new-question"
              type="text"
              value={questionLabel}
              onChange={(e) => setQuestionLabel(e.target.value)}
              style={controlInputStyle}
            />
          </div>
          <div>
            <label htmlFor="case-new-question-kind" style={controlLabelStyle}>
              Question type
            </label>
            <CustomSelect
              id="case-new-question-kind"
              value={questionKind}
              onChange={(e) => setQuestionKind(e.target.value as ProgramCaseFieldKind)}
              style={{ width: '100%' }}
            >
              {PROGRAM_CASE_FIELD_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </CustomSelect>
          </div>
        </div>
        {questionKind === 'select' ? (
          <div>
            <label htmlFor="case-new-question-choices" style={controlLabelStyle}>
              Choices (comma-separated)
            </label>
            <input
              id="case-new-question-choices"
              type="text"
              value={questionChoices}
              onChange={(e) => setQuestionChoices(e.target.value)}
              style={controlInputStyle}
            />
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}
          >
            <Checkbox
              checked={questionRequired}
              onChange={(e) => setQuestionRequired(e.target.checked)}
            />
            Must answer at intake
          </label>
          <GlassButton type="button" size="sm" tone="clear" onClick={handleAddQuestion}>
            Add question
          </GlassButton>
        </div>
      </div>

      <ProgramCaseCatalogFields
        stageCount={current.stages.length}
        stageLabel={stageLabel}
        setStageLabel={setStageLabel}
        onAddStage={handleAddStage}
        serviceCount={current.services.length}
        serviceLabel={serviceLabel}
        setServiceLabel={setServiceLabel}
        serviceUnit={serviceUnit}
        setServiceUnit={setServiceUnit}
        onAddService={handleAddService}
      />
    </ComposerSection>
  );
}
