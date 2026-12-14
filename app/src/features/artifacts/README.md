---
surface: artifacts
purpose: Let nonprofit staff edit and review one report with its recorded evidence.
audience: operator
status: partial
authority: >-
  Authenticated active public.nonprofit_team membership and feature:financial_command_center via public.can_access_org_report(nonprofit_id) and public.org_report_version_access(artifact_id, nonprofit_id, writing), enforced on public.org_artifacts by restrictive policies org_report_select_guard, org_report_insert_guard, org_report_update_guard, and org_report_delete_guard (composed with permissive policies "Team can read org artifacts", "Team can insert org artifacts", and "Team can update org artifacts"), on public.org_artifact_versions by restrictive policies org_report_version_select_guard, org_report_version_insert_guard, org_report_version_update_guard, and org_report_version_delete_guard (composed with permissive policies "Team can read org artifact versions" and "Team can insert org artifact versions"), and on all C02 report writes by SECURITY DEFINER RPC public.save_org_report_revision (anon holds zero table or function privileges; introspected live on production 2026-11-22).
reads: ['@api/domains/orgReportArtifacts']
writes: ['@api/domains/orgReportArtifacts']
upstream: []
downstream: []
information_budget:
  primary: Edit the selected nonprofit report.
  secondary:
    - Saved revision and unsaved changes
    - Gaps requiring review
    - Preview and download
  deferred:
    - Source records and citation details
    - Saved revision history
    - Template, scope and brand settings
proven_by:
  - src/features/artifacts/report-editor/ReportEditor.test.tsx
  - src/api/domains/orgReportArtifacts.test.ts
  - supabase/tests/artifactsC02Authority.test.sql
  - .claude/plans/2026-11-22-artifacts-c02-authority-verify/security-attestation.md
  - .claude/plans/2026-11-22-artifacts-c02-authority-verify/schema-attestation.md
  - .claude/plans/2026-09-09-reporting-editor/tests.md
---

# Artifacts

The document spine. An **artifact** is a nonprofit-facing document Phil drafts and a
person then edits: a board report, meeting minutes, an annual report, a funder update.

Import only through the barrel:

```ts
import { citationIntegrity, readCitationSpans } from '@features/artifacts';
```

Data access is `orgArtifactsApi` behind `@api`. Nothing in this feature reads a table.

## The one design decision everything else follows from

**An artifact is a ProseMirror document tree, not a string.**

Store markdown or HTML and you get a document you can render. Store a tree and you
get a document you can attach _provenance_ to, because a citation becomes a mark on
a range of text rather than a footnote at the end of a paragraph.

## Citations are marks, not offsets

The obvious design keeps citations in a side table with `(start, end)` offsets into
the document. That is wrong here and expensively so: every keystroke before an offset
invalidates it, so keeping N citations correct across an editing session costs an O(N)
remap per transaction, and goes quietly wrong the first time a remap is missed.

A mark rides the document. ProseMirror already maps every position through every
transform, so a citation attached as a mark stays attached to its words through
typing, reflow, paste, and undo, for free. There is no offset to keep correct because
there is no offset.

## A surviving mark is not a surviving claim

This is the part that makes the feature worth building.

If Phil writes "we served 412 people" cited to an outcome row, and someone edits 412
to 500, the mark is still attached and now vouches for a number no evidence supports.
So the mark carries `h`, a hash of the text it covered when it was attached, and a
citation is **intact** only while that hash still matches.

Editing inside a cited range breaks the seal, visibly. A reader can then be shown
which sentences are still traceable to the workspace and which a human wrote or
changed. A funder can be handed a document where every figure is either cited or
plainly marked as not.

Staleness is **derived on read and never stored**. A stored flag would be a field
that can disagree with the document sitting next to it.

## Things that look like bugs and are not

- **Consecutive text nodes are joined before hashing.** ProseMirror splits a text node
  wherever any _other_ mark starts or stops, so one cited sentence containing a bold
  word is three nodes carrying the same citation. Hashing them separately would hash
  fragments and report every such sentence stale the moment it was written.
- **Hashing is FNV-1a, not SHA-256.** This detects human editing, not an adversary
  forging a seal, and it runs on every save. A crypto hash would make the save path
  async for no gain against the actual threat.
- **Whitespace is normalized before hashing, case is not.** Reflowing a paragraph is
  not a content change; changing "no" to "No" can be.
- **`org_artifacts.citation_refs` in Postgres is not a count.** It is a GENERATED
  membership index for GIN containment ("which artifacts cite this evidence row") and
  holds duplicates by construction. Counting is `citationIntegrity`, here.

## Layout

| Path                               | What                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `citations/citationMarks.ts`       | The citation contract: hashing, span reading over JSON, integrity. Pure. |
| `citations/CitationMark.ts`        | The TipTap mark. `inclusive: false` lives here.                          |
| `citations/citationRanges.ts`      | The same reading over a live ProseMirror doc, carrying positions.        |
| `citations/citationTrustPlugin.ts` | Decorations for the trust view.                                          |
| `citations/CitationTrust.ts`       | The extension that installs the plugin, and pulls in its CSS.            |
| `citations/citationTrust.css`      | Intact / stale styling, on theme tokens.                                 |
| `citations/useCitationTrust.ts`    | React view of the plugin state.                                          |
| `citations/CitationTrustBar.tsx`   | The one-line summary above an editor.                                    |
| `index.ts`                         | The barrel.                                                              |

## Two walkers, on purpose

`citationMarks.ts` walks stored JSON and imports no ProseMirror, so it runs in a
renderer, a test, or on a server. `citationRanges.ts` walks a live document because a
decoration needs positions, which JSON does not carry. Neither can do the other's job.

Two walkers is two chances to disagree, so the _decision_ is not duplicated: the range
walker defers to `isCitationIntact` and `normalizeCitedText`. Hashing exists once.
`citationRanges.test.ts` also runs both over the same document and asserts identical
verdicts, so editing either adjacency rule fails rather than drifts.

## Using it

```ts
import {
  CitationMark,
  CitationTrust,
  useCitationTrust,
  CitationTrustBar,
} from '@features/artifacts';

const editor = useEditor({ extensions: [StarterKit, CitationMark, CitationTrust] });
const trust = useCitationTrust(editor);
// <CitationTrustBar summary={trust} />
// editor.commands.setCitation({ ref: 'outcome:9f2a' })   // seals the selection
```

## Deliberately absent: a re-seal command

There is no `resealCitation`. It would be three lines, and it is the one command that
can launder an edited claim back into looking traceable. Re-sealing should follow
re-verification against the evidence row, not a button a person can press because the
highlight annoys them. When that path exists it belongs with the evidence resolver.

## Five verdicts, not a boolean

A citation can fail in two independent ways, so the trust view reports five states:

| verdict            | meaning                                               |
| ------------------ | ----------------------------------------------------- |
| `traceable`        | text unedited **and** the cited value still matches   |
| `edited`           | somebody changed the covered text                     |
| `evidence-changed` | text unchanged, the data underneath moved             |
| `unresolved`       | points at nothing in this workspace                   |
| `unsealed`         | attached before value sealing, so drift is unknowable |

**Before evidence resolves, everything reads `unresolved`.** It must never default to
traceable while a fetch is in flight, or the view lies for the first second of every load.

Resolution is async and the plugin is synchronous, so `useArtifactEvidence` fetches and
pushes results in via `setResolvedEvidence`. It reacts to the SET OF REFS, not the
document, so typing costs nothing.

## Re-sealing is governed

`canReseal(verdict)` is the single rule, and the shape surprises people:

- `edited` and `unsealed` are **allowed**, with attribution. Whether a rewritten sentence
  is still carried by its evidence is a judgement no machine can make, so a named human
  makes it.
- `evidence-changed` is **refused**. This is the case that most looks like it wants a
  re-seal. The text still says 412; the row now says 407. Re-sealing would make the
  document report as traceable to data that says something else, which is not a weaker
  claim but a false one. Edit the sentence or drop the citation.
- `unresolved` and `traceable` are refused too: nothing to seal against, and a no-op.

`resealCitation` also takes the ref from the existing mark, never from the caller, so it
can re-attest a citation but never silently re-point one.

## Templates

A template is an evidence declaration plus a document skeleton, and the pairing is the
point: a prompt-only template produces a document nobody can check, a skeleton-only one
produces a document nobody can fill.

System templates are FILES (`supabase/functions/_shared/philV3/templates/*.md`) generated
into both runtimes, because they are code: reviewed, diffable, identical for every org.
Org templates are rows in `org_artifacts` with `kind = 'template'`, because they belong to
one nonprofit and must never need a deploy. See
[ARTIFACT_TEMPLATES.md](../../../docs/engineering/ARTIFACT_TEMPLATES.md).

`planTemplate` decides, per section, what happens when evidence is thin:

| outcome         | when                                                         |
| --------------- | ------------------------------------------------------------ |
| `fill`          | enough resolved                                              |
| `state-absence` | nothing resolved, and the document says so. **The default.** |
| `omit`          | nothing resolved, and the template asked to drop it          |
| `block`         | nothing resolved, and the document is refused                |
| `prose`         | the section declared no evidence at all                      |

`state-absence` is the default deliberately. Silently omitting a section is how a board
report comes to imply a program had no outcomes when nobody ever recorded any, and the
reader cannot tell "nothing happened" from "nothing was entered". Same rule the citation
verdicts follow.

`planTemplate` takes COUNTS, not records, so structure decisions cannot see a donor name
or a figure.

## Not built yet

Rendering a plan into an actual document (the composer), fork-on-edit for org templates,
and the docx / pdf renderers. The contract in `citationMarks.ts` is independent of all
three, which is why it stays pure.
