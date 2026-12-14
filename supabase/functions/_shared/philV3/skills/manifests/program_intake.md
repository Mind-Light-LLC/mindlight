---
name: program_intake
label: 'Add a program'
goal: 'Stage a new program for approval'
version: 1.0.0
tier: light
workspace: programs
slash: new-program
approvalClass: commits_on_approve
inputs: '{ nonprofitId; one create-a-program command sentence }'
outputs: 'a staged program-create draft validated through the mirrored PROGRAM_DRAFT_CONTRACT, or one ask for the program name'
sources:
  - table: nonprofit_programs
    access: write
    via: 'staged only; the client program-create assistant action executes after human approval'
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - 'stages a program-create draft on draftAction; NOTHING writes until a human approves the staged card'
abstainWhen:
  - 'the message is a question about creating rather than a create command (falls through to assist or strategize)'
  - 'no program name can be grounded, in which case the turn asks for one instead of staging'
  - 'the create names another record kind (campaign, event, grant), which routes to its own flow'
---

Phil program_intake skill (Edge / Deno runtime).

Creation by conversation: a `commits_on_approve` skill that turns "create a
program called Community Food Pantry, weekly, aiming for 150 households a week"
into a STAGED program draft. The candidate is validated through the mirrored
`PROGRAM_DRAFT_CONTRACT` (`_shared/philV3/creation`, held verbatim to the
Blueprint sheet's contract by `creation:mirror:check`), so Phil and the sheet
can never disagree about what a valid program is.

─────────────────────────────────────────────────────────────────────────
GROUNDED FIELDS ONLY, SINGLE TURN THIS WAVE
─────────────────────────────────────────────────────────────────────────

Extraction is deterministic and reads ONE sentence: a name (quoted, "called X",
or the create descriptor), a category mapped onto the closed taxonomy, a
frequency, and one stated outcome target. Nothing is invented: an absent field
stays an open question listed on the staged card ("Still open: category, a
start date"), never a guessed default. With no groundable name the turn ASKS
(one question, one example) instead of staging.

The text is a RESULT LINE; the conversational prose rides the staged card on
`draftAction.prose`. core.ts stages this class and never auto-calls `commit()`;
approval executes CLIENT-SIDE through the existing `program-create` assistant
action (draft / approval / audit), so this skill is never the thing that
writes. It makes NO model call and needs no port. Multi-turn continuation and
template cloning arrive with the program rail.

Consumes the contracts ONLY via `../mod.ts`. No cross-runtime import. No
`any`. No em dashes.
