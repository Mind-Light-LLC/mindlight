// Thin re-export barrel. The navigation config is split by concern under
// ./navigation/* so every entry, key, label, route, and order is preserved
// verbatim while keeping each module under the modularity limit. All existing
// importers of '@/config/navigation' keep working unchanged.

export { resolveNavTo, NAV_DROPDOWNS, getPermittedNavigation } from './navigation/dropdowns';

export {
  NAV_TOP_LINKS,
  NAV_TOP_PRODUCT_CHILDREN,
  NAV_TOP_USE_CASES_CHILDREN,
  NAV_TOP_RESOURCES_CHILDREN,
  NAV_TOP_TRUST_CHILDREN,
  NAV_TOP_DROPDOWN_CHILDREN,
} from './navigation/top-links';
export type { NavDropdownChild } from './navigation/top-links';

export { FOOTER_COLUMNS, getPermittedFooter } from './navigation/footer';

export { ROUTE_THEMES } from './navigation/route-themes';

export { getPermittedMobileNavigation } from './navigation/mobile';
