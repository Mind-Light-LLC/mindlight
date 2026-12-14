---
name: skill_builder
label: 'Skill builder'
goal: 'Describe a document your team writes and Phil builds the skill'
version: 1.0.0
tier: strong
workspace: phil
slash: skill-builder
approvalClass: commits_on_approve
inputs: 'free-form description of the skill to build, following /skill-builder'
outputs: a draft org skill recipe staged for approval (draftAction kind skill_builder)
sources:
  - table: phil_org_skills
    access: write
    via: entrypoint commit action only
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - INSERT phil_org_skills (only in the approved entrypoint commit)
abstainWhen:
  - the message does not describe what the skill should produce
  - 'the description cannot be shaped into a valid, bounded recipe'
  - the drafted slug collides with a built-in or existing org skill
---

Phil skill_builder skill (Edge / Deno runtime).

Conversational skill creation: "build me a skill that writes our volunteer
spotlight" becomes a DRAFT `PhilSkillRecipe` staged for human approval. A
`commits_on_approve` skill: the chat loop STAGES the draft recipe on
`envelope.artifacts.draftAction` (kind `skill_builder`) and writes NOTHING;
the INSERT into `phil_org_skills` happens only in the entrypoint's
`skill_builder` commit action after an explicit approval, through
`commit()` on the injected port.

The drafted recipe is model-produced but NEVER trusted as-is: the reply is
parsed through the SAME strict `parsePhilSkillRecipe` validator the org
loader uses (bounds, closed source list, slug shape), the origin is forced
to `org`, and a slug collision with a built-in recipe or an existing org
skill abstains rather than shadowing. The skill makes NO factual claim
about the org (the recipe is a proposal, not an assertion), so the
evidence gate is a structural no-op for it.

Consumes the spine ONLY via sibling modules. No cross-runtime import. No
`any`. No em dashes.
