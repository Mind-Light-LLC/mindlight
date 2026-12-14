# Campaigns

Capital and annual campaign workspace for nonprofit teams: campaign creation, quiet-phase orchestration, case-for-support drafting, major-donor prospecting, and pledge tracking.

## Entry points

- `CampaignsView.tsx` (dashboard tab: `campaigns` under `/dashboard/:id`, gated behind the `verified` tier)
- `CampaignWizard.tsx` (new-campaign wizard launched from the view)
- `QuietPhaseDashboard.tsx`, `CaseBuilder.tsx`, `CampaignPhases.tsx` (campaign workspace surfaces)
- `MajorDonors.tsx`, `PledgeTracker.tsx` (also re-exported for the donors feature to embed)

## Internal structure

- `components/` (campaign cards, view header, overview section, timeline panel)
- `hooks/` (`useCampaigns`, `useCampaignsLogic`, `useCampaignEntityLinks` and tests)
- `wizard/`, `case-builder/`, `major-donors/`, `pledge-tracker/`, `timeline/` (per-tab pieces)
- `document-editor/` (`CampaignDocumentEditor` plus toolbar, data sidebar, `useCampaignDocument`)

## Imports

Use the barrel: `import { CampaignsView, useCampaigns } from '@features/campaigns'`. Do not import deeper than the feature root from other features.

## Related docs

- [`docs/campaigns/CAMPAIGN-WIZARD.md`](../../../docs/campaigns/CAMPAIGN-WIZARD.md)
- [`docs/campaigns/CAMPAIGN-TYPES-GUIDE.md`](../../../docs/campaigns/CAMPAIGN-TYPES-GUIDE.md)
