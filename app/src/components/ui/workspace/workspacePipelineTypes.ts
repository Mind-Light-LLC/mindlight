export interface WorkspacePipelineStepDef {
  id: string;
  label: string;
  caption?: string;
  /** Child tab id to activate when the user chooses this pipeline stage */
  navigateTab?: string;
}
