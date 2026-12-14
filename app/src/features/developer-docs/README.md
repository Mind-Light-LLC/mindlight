---
surface: developer-docs
purpose: Document the Mind Light REST API at /developers and api.mindlight.studio.
audience: public
status: shipped
authority: Public signed-out documentation route; no tenant reads or data writes.
reads: []
writes: []
upstream: []
downstream: []
information_budget:
  primary: Browse the REST API guide and endpoint reference.
  secondary:
    - Quickstart, authentication, errors, and rate limits
    - Endpoint search filter and base URL
  deferred:
    - Platform status page and support contact
proven_by:
  - src/features/developer-docs/DeveloperDocsPage.test.tsx
---

# Developer Docs

Public REST API documentation served at `/developers` (and `/developers/errors`) and as the root of `api.mindlight.studio`.

Import only through the barrel:

```ts
import { DeveloperDocsPage } from '@features/developer-docs';
```

The endpoint reference in `reference.generated.ts` and `reference.generated.json` is generated from the built API route catalog.
