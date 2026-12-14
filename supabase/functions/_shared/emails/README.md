# Email templates (React Email)

Single source of truth for every transactional and auth email Mind Light sends.
Each email is a React Email component rendered server-side to inline HTML by the
`send-email` edge function. There is no email HTML built in the browser or
duplicated across functions.

## Edit and preview

```bash
npm run email:dev      # live preview at localhost:3000, hot reloads as you edit
npm run email:export   # render all templates to .react-email-out/ (debug only)
```

`email:dev` opens a gallery of every template, each rendered with its
`PreviewProps` sample data. Edit a `.tsx`, watch it update live. This is the
intended way to work on emails. Do not hand-edit HTML.

## Add a template

1. Create `<Name>Email.tsx`:
   - default-export the component,
   - export a `<Name>EmailProps` interface,
   - add a `<Name>Email.PreviewProps` static so the gallery has sample data.
     Compose from `BaseLayout` and the shared primitives (`EmailHeading`,
     `EmailText`, `EmailButton`, `HighlightBox`) so branding stays consistent.
2. Register it in `index.ts`: add one `REGISTRY` entry with a `subject(props)`
   function. The `satisfies TemplateEntry<Props>` check keeps the subject and the
   component prop type in lockstep.
3. Send it: callers pass `{ template: '<name>', props }`. Browser code uses the
   typed methods in `src/api/domains/email.ts`; edge code posts to `send-email`.

## Dual-runtime import rule

Templates use BARE specifiers (`react`, `@react-email/components`) and explicit
`.ts` / `.tsx` import extensions. The same files resolve in two runtimes:

- Deno (edge render): each sending function's `deno.json` maps the bare
  specifiers to `npm:` versions. `_shared/emails/deno.json` does the same so the
  Deno LSP type-checks these files cleanly in the editor.
- Node (`email dev` preview): resolves from the root `node_modules`
  (`react-email`, `@react-email/components` are dev dependencies).

Do not use `npm:` or `https:` prefixes inside template files; that breaks the
Node preview. Keep imports bare.

## Versions and why

- `@react-email/components@1.0.12` is pinned in both runtimes.
- The Deno render path pins `react` and `react-dom` to `19.2.6` (the version
  `@react-email/render` resolves to under Deno). This is isolated to the edge
  render path. The app and the Node preview run React 18. Output is identical
  static HTML, so this version split does not affect what recipients see.
- `deno.json` sets `types: ["npm:@types/react@18"]` so `deno check` and the editor
  resolve the React JSX namespace. Deno does not auto-associate `@types/react`
  with `npm:react`.

## How sends flow

- Browser app emails: `src/api/domains/email.ts` -> `send-email` (renders here).
- Ticket confirmation: `_shared/ticketConfirmationEmail.ts` -> `send-email`.
- Auth emails: `send-auth-email` (see that function for the hosted-template toggle).

`send-email` owns the locked `from` address, the anonymous-recipient allowlist,
and the rate limit. Templates never set the sender.
