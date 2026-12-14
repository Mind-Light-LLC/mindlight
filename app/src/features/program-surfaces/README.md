# Program surfaces

Declarative **program home** modules rendered from `nonprofit_programs.workspace_config.program_surface_v1`. Phil proposes surface JSON in Phase 2; this feature owns the closed renderer registry.

## Entry points

- `ProgramSurfaceHome` (mounted from `ProgramWorkspaceView` Home tab)
- `useProgramSurface` (parses workspace_config; on by default, dark only when `VITE_PROGRAM_SURFACES=0`)

## Internal structure

- `components/`: `ProgramSurfaceHome` orchestrator
- `hooks/`: `useProgramSurface`
- `modules/`: one folder per module type (`inventory_catalog`, `field_sites`, etc.)
  - `StagedRecordsModule/` (stages from `module.config.stages`, a stamped `data.stage_log`) and
    `ConfidentialNotesModule/` (`program_surface_notes`, read by nothing server-side; pinned by
    `programSurfaceNotes.test.ts`; `config.for` names the board the notes attach to).
- `registry/`: type to component map
- `field-channels/`: connect a field worker's phone to a program's tools. `FieldWorkersPanel` (enroll + list, rendered on the Home tab), `FieldWorkerAddForm`, and `useFieldChannels` (wraps the `programFieldChannelsApi` `@api` domain over `program_field_channels`). The inbound Edge handler resolves these enrollments via `supabase/functions/_shared/programFieldRouting.ts`; today only inventory tools have an inbound path (the MMS capture agent). Channel-agnostic (SMS/MMS via Twilio today; not iMessage).

## Imports

Use the barrel: `import { ProgramSurfaceHome, useProgramSurface } from '@features/program-surfaces'`.

## Related docs

- `.claude/plans/program-generative-surfaces/spec.md`
