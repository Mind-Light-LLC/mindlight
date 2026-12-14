---
surface: files
purpose: Inspect and reuse the source files behind organizational work.
audience: staff
status: partial
authority: Authenticated SELECT through workspace_files and workspace_file_extractions nonprofit_team membership policies, introspected 2026-09-11.
reads: [public.workspace_files, public.workspace_file_extractions]
writes: [public.workspace_files]
upstream: []
downstream: [phil]
information_budget:
  primary: Find and open the source file needed for the current work.
  secondary: [Upload a file, Inspect extraction completeness, Review proposed facts]
  deferred: [Supporting quotes and source locations, Source revision]
proven_by: [src/features/files/finder/FileEvidencePanel.test.tsx, npm run schema:gate]
---

# files

Workspace Library drawer: upload, preview, download, and discipline folders (including **Development → Marketing materials** for export PDF references). Import via `@features/files` only.

- `FilesPanel` — right-side drawer from Home
- `uploadWorkspaceFile` — shared upload pipeline (`@api`)
- Storage path: `nonprofit-assets/{orgId}/workspace/{uuid}-{filename}`

## Layering

Both dialogs this feature raises (`FilesUploadModal`, `FilePreviewModal`) are portalled to `document.body` and sit on `zIndex.workspaceDialog` from `@styles/tokens`. Both are required: the workspace content column (`<main>`) is a stacking context, so a z-index alone cannot climb above the Files window. Do not type a number here.

## Auto-filing on upload (`upload/`)

Choosing a file classifies it before anything is stored:

- `uploadLexicon.ts` — the evidence table. A weighted list, not a tree, so one term can score several disciplines (a donation record is donor data and finance data).
- `classifyUpload.ts` — scores the file name plus any cheaply extracted text, then files it only if the winner clears `MIN_CONFIDENCE` **and** leads the runner-up by `MIN_MARGIN`. Otherwise it returns `null` and the file goes to **Unfiled**.
- `readCheapText.ts` — head of a text-shaped file, no parser and no network. PDFs and .docx return null, and the file name carries the decision.

Mime type never picks a discipline; it only refines the folder inside one the words already won. The user can always correct the destination before uploading, and the correction is what gets stored.
