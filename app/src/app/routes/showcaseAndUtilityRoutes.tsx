/* eslint-disable no-restricted-syntax -- Route-level code splitting is required for initial-load performance. */
import { lazyNamedRoute } from '@/app/routes/lazyRoute';
import type { PublicAppRoute } from '@/app/routes/types';

const loadShowcaseRoutes = () => import('@config/showcaseLazyRoutes');

const NotFound = lazyNamedRoute(loadShowcaseRoutes, 'NotFound');
const DoorCheckInPage = lazyNamedRoute(loadShowcaseRoutes, 'DoorCheckInPage');
const MagicPacketRoutePage = lazyNamedRoute(
  () => import('@features/network'),
  'MagicPacketRoutePage',
);

const WidgetPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'WidgetPreviewPage')
  : null;
const PhilAnswerPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'PhilAnswerPreviewPage')
  : null;
const CardGridPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'CardGridPreviewPage')
  : null;
const ConnectorFlowPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'ConnectorFlowPreviewPage')
  : null;
const StencilGalleryPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'StencilGalleryPage')
  : null;
const CanonicalMockupPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'CanonicalMockupPreviewPage')
  : null;
const CampaignBlueprintPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'CampaignBlueprintPreviewPage')
  : null;
const StakeholderWorkspacesPreviewPage = import.meta.env.DEV
  ? lazyNamedRoute(() => import('@features/design-previews'), 'StakeholderWorkspacesPreviewPage')
  : null;

export function buildShowcaseAndUtilityRoutes(): PublicAppRoute[] {
  return [
    { path: '/checkin/:token', element: <DoorCheckInPage /> },
    { path: '/packet/:token', element: <MagicPacketRoutePage /> },
    ...(WidgetPreviewPage ? [{ path: '/__previews/widgets', element: <WidgetPreviewPage /> }] : []),
    ...(PhilAnswerPreviewPage
      ? [{ path: '/__previews/phil-answers', element: <PhilAnswerPreviewPage /> }]
      : []),
    ...(CardGridPreviewPage
      ? [{ path: '/__previews/card-grid', element: <CardGridPreviewPage /> }]
      : []),
    ...(ConnectorFlowPreviewPage
      ? [{ path: '/__previews/connector-flows', element: <ConnectorFlowPreviewPage /> }]
      : []),
    ...(StencilGalleryPage
      ? [{ path: '/__previews/card-stencils', element: <StencilGalleryPage /> }]
      : []),
    ...(CanonicalMockupPreviewPage
      ? [{ path: '/__previews/mockup', element: <CanonicalMockupPreviewPage /> }]
      : []),
    ...(CampaignBlueprintPreviewPage
      ? [{ path: '/__previews/campaign-blueprint', element: <CampaignBlueprintPreviewPage /> }]
      : []),
    ...(StakeholderWorkspacesPreviewPage
      ? [
          {
            path: '/__previews/stakeholder-workspaces',
            element: <StakeholderWorkspacesPreviewPage />,
          },
        ]
      : []),
    { path: '*', element: <NotFound /> },
  ];
}
