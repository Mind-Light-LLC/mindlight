---
name: surface_edit
label: 'Add a program tool'
goal: 'Stage a tool onto the open program workspace for approval'
version: 1.0.0
tier: light
workspace: programs
slash: add-tool
approvalClass: commits_on_approve
inputs: '{ nonprofitId; the open programId from the turn context; one add-a-tool command sentence }'
outputs: 'a staged program-surface-edit draft naming one closed-set module, or one ask for the tool kind or the program'
sources:
  - table: nonprofit_programs
    access: write
    via: 'staged only; the client program-surface-edit assistant action commits after human approval'
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - 'stages a program-surface-edit draft on draftAction; NOTHING writes until a human approves the staged card'
abstainWhen:
  - 'the turn carries no open-program context, in which case it asks the user to open the program rather than guessing a target'
  - 'no closed-set tool kind can be grounded in the sentence, in which case it asks which kind instead of staging'
  - 'the message is a question about tools, a program create (program_intake owns those), or names another record kind (campaign, event, grant, form), each of which routes to its own flow'
---

Phil surface_edit skill (Edge / Deno runtime).

Recomposition by conversation: a `commits_on_approve` skill that turns "track
school supply kits too" said INSIDE a program workspace into a STAGED surface
edit: one module from the CLOSED `program_surface_v1` set (`inventory_catalog`,
`field_sites`, `volunteer_shifts`, `kpi_strip`, `quick_links`) with a grounded
or default title. The closed set is the whole vocabulary, which is the
design-manifest rule ("a module that cannot render must not be proposable")
enforced at the only place a proposal is born.

─────────────────────────────────────────────────────────────────────────
GROUNDED TARGET ONLY, SINGLE MODULE PER STAGE
─────────────────────────────────────────────────────────────────────────

The target program is the OPEN one: `ctx.extra.programId`, resolved and
uuid-bounded by the ingress from the program-scoped dock, never extracted from
model output. Off that surface the skill ASKS the user to open the program
rather than guessing which of their programs was meant. When the sentence
grounds no closed-set kind, it ASKS which kind (listing the five) instead of
staging a default.

The text is a RESULT LINE; the conversational prose rides the staged card on
`draftAction.prose`. core.ts stages this class and never auto-calls `commit()`;
approval executes CLIENT-SIDE through the governed `program-surface-edit`
assistant action, which reloads the program row, rebuilds the module through
`createProgramSurfaceModule`, revalidates the whole surface through
`parseProgramSurfaceV1`, and updates through the authenticated manage-programs
door. This skill is never the thing that writes. It makes NO model call and
needs no port.

Consumes nothing from the spine (pure predicate + extraction). No
cross-runtime import. No `any`. No em dashes.
