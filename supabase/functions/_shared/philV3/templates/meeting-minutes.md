---
slug: meeting-minutes
title: Meeting minutes
goal: Minutes with decisions and owners, folding in cited org updates where they exist
workspace: team
sector: null
version: 1.0.0
filing:
  discipline: programs
  folder: general
sections:
  - key: attendance
    heading: Present
    requires: []
    minEvidence: 0
    onMissing: state
  - key: updates
    heading: Updates since last time
    requires: [program, outcome]
    minEvidence: 0
    onMissing: omit
  - key: decisions
    heading: Decisions
    requires: []
    minEvidence: 0
    onMissing: state
  - key: actions
    heading: Who is doing what
    requires: []
    minEvidence: 0
    onMissing: state
---

Minutes whose point is the decisions and the owners, not the narration.

Most of this document is what people said, which is not org data and carries no citation.
The updates section is the exception: where the workspace already knows a program moved,
it is folded in cited rather than retyped from memory.

`updates` is the one section in the shipped set using `onMissing: omit`. A meeting with no
recorded program movement genuinely had no such updates to report, and an empty heading
there is noise rather than a disclosure. Everywhere else absence is stated.
