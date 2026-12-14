/**
 * @module features/creation-studio
 *
 * The record-agnostic Blueprint sheet pattern kit. Imports NOTHING from other
 * features (programs / campaigns / grants / phil), so there is no barrel cycle;
 * each record type wires this kit up on its own side (Programs in
 * `features/programs/blueprint`). Types and contract helpers stay pure TS so the
 * Phil staged-creation companion spec can mirror them to the Edge `_shared`
 * layer verbatim.
 */

export { BlueprintSheet } from './BlueprintSheet';
export type { BlueprintSheetProps } from './BlueprintSheet';

export { draftCompletion, isAnswered } from './completion';
export type { CompletionField } from './completion';

export { WhyNowStrip } from './WhyNowStrip';
export { AdaptiveIntentPanel } from './AdaptiveCreationSteps';
export type { AdaptiveIntentPanelProps } from './AdaptiveCreationSteps';
export {
  ADAPTIVE_CREATION_PRESETS,
  synthesizeEventDraft,
  synthesizeDonorEmailDraft,
  type AdaptiveCreationDomain,
  type AdaptiveIntentChoice,
} from './adaptiveCreationPresets';
export type { WhyNowStripProps } from './WhyNowStrip';

export { CurrencyField } from './controls/CurrencyField';
export type { CurrencyFieldProps } from './controls/CurrencyField';
export { DateField, DEFAULT_DATE_PRESETS } from './controls/DateField';
export type { DateFieldProps, DatePreset } from './controls/DateField';
export { CountField } from './controls/CountField';
export type { CountFieldProps } from './controls/CountField';
export { CategoryChipField } from './controls/CategoryChipField';
export type { CategoryChipFieldProps, CategoryOption } from './controls/CategoryChipField';
export { CategoryChipMultiField } from './controls/CategoryChipMultiField';
export type { CategoryChipMultiFieldProps } from './controls/CategoryChipMultiField';
export { ProvenanceChipRow } from './controls/ProvenanceChipRow';
export type { ProvenanceChipRowProps } from './controls/ProvenanceChipRow';
export { CoverField } from './controls/CoverField';
export type { CoverFieldProps, CoverIconOption } from './controls/CoverField';
export { CoverTexture } from './covers/CoverTexture';
export {
  GRAIN_COVERS,
  GRAIN_NOISE_DATA_URI,
  DITHER_DOT_LAYER,
  DITHER_CELL,
  TEXTURE_OPACITY,
  findGrainCover,
  isGradientCover,
} from './covers/grainCovers';
export type { GrainCover, CoverTexture as CoverTextureKind } from './covers/grainCovers';
/**
 * The composer's field styles. These are exported deliberately: Programs,
 * Campaigns and Volunteers each carried a byte-identical private copy of this
 * block, and `volunteers/blueprint/composerStyles.ts` said why in its own
 * header, that the module "is not exported from the kit's barrel, and deep
 * imports are not allowed". So three workspaces duplicated it, and when the
 * frozen ink in it turned out to be invisible on the evening ground the same
 * bug had to be fixed in three places. One export removes the reason to copy.
 */
export {
  controlLabelStyle,
  controlInputStyle,
  controlHintStyle,
  controlHintBlockStyle,
  controlErrorStyle,
  controlFieldStyle,
  chipBaseStyle,
  selectedChipStyle,
} from './controls/controlStyles';

export { ComposerSection } from './controls/ComposerSection';
export type { ComposerSectionProps } from './controls/ComposerSection';

export { deriveFinancialScale } from './controls/currencyScale';
export type { FinancialScaleInput } from './controls/currencyScale';

export {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  nonNegativeNumber,
  oneOf,
  requireNonEmpty,
} from './contractHelpers';

export { PROVENANCE_DRIVERS, PROVENANCE_DRIVER_LABELS } from './types';
export type {
  ProvenanceDriver,
  CreationContext,
  DraftContract,
  DraftValidationIssue,
  DraftValidationResult,
  FinancialScale,
  WhyNowFact,
  WhyNowSuggestion,
} from './types';
