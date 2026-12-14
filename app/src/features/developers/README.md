---
surface: developers
purpose: Manage REST API keys, view 14-day usage, and inspect the 30-day request log in Settings.
audience: operator
status: shipped
authority: Authenticated org members can read access, usage, and request logs; leadership roles (owner or admin) create, rotate, and revoke API keys, enforced server-side in phil-ops.
reads: ['@api']
writes: ['@api']
upstream: [feature-flags]
downstream: []
information_budget:
  primary: Manage REST API keys and inspect recent API activity.
  secondary:
    - API access status header
    - 14-day usage summary and 30-day request log tabs
  deferred:
    - Full public API reference at /developers
proven_by:
  - src/features/developers/__tests__/DevelopersPanel.test.tsx
  - src/features/developers/__tests__/DevelopersPanelData.test.tsx
  - src/features/developers/__tests__/DevelopersSettingsSection.test.tsx
---

# Developers

The developer portal inside workspace Settings for `https://api.mindlight.studio`.

Import only through the barrel:

```ts
import { DevelopersPanel, DevelopersSettingsSection } from '@features/developers';
```

All reads and mutations go through `developerApi` behind `@api`.
