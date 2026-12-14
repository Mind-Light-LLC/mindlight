/**
 * Monday.com Work OS, as a connector spec.
 *
 * Monday.com exposes a cursor-paged GraphQL v2 API (`POST https://api.monday.com/v2`
 * with `API-Version: 2024-10` and `Authorization: <apiKey>`). Boards hold either
 * grant pipeline trackers (`numbers`, `status`, `date` columns) or constituent
 * directories (`email`, `phone`, organization columns).
 *
 * `baseUrl` and `auth` are intentionally omitted here just like `quickbooks.ts`
 * and `salesforce.ts`: GraphQL POST queries, multi-board cursor walks, and
 * `ComplexityException` budget backoff execute in `MondayAdapter` and
 * `connectorImport/mondayPages.ts` rather than `SpecDrivenAdapter`'s GET walker.
 *
 * No `any`. No em dashes.
 */
import { defineConnector } from '../defineConnector.ts';

export const mondaySpec = defineConnector({
  slug: 'monday',
  name: 'Monday.com',
  vendor: 'Monday.com',
  transport: 'rest_api_key',
  credentials: ['MONDAY_API_KEY'],
  endpoints: {
    items_page: {
      path: 'v2#items_page',
      page: {
        style: 'cursor',
        param: 'cursor',
        cursorPath: 'data.boards.0.items_page.cursor',
        sizeParam: 'limit',
        size: 100,
      },
      itemsPath: 'data.boards.0.items_page.items',
      since: 'updated_at',
    },
  },
  entities: {
    grant_application: {
      from: 'items_page',
      map: {
        external_id: 'id',
        opportunity_title: 'name',
        opportunity_external_id: 'board.id',
        funder_name: 'funder',
        status: 'status',
        amount_requested: 'amount_requested',
        amount_awarded: 'amount_awarded',
        submitted_at: 'submitted_at',
        decided_at: 'decided_at',
        deadline: 'deadline',
        source_updated_at: 'updated_at',
      },
      transforms: {
        amount_requested: 'parseAmount',
        amount_awarded: 'parseAmount',
        submitted_at: 'isoTimestamp',
        decided_at: 'isoTimestamp',
        deadline: 'isoTimestamp',
        source_updated_at: 'isoTimestamp',
      },
      unmapped: {
        program_external_id:
          'Monday board items track grant opportunities and tasks without a native internal program identifier',
        currency: 'Monday numbers columns store numeric amounts without an ISO currency code',
        period_start:
          'Monday grant tracker items default date columns to deadlines and decisions rather than performance period start',
        period_end:
          'Monday grant tracker items default date columns to deadlines and decisions rather than performance period end',
        deleted_at:
          'Monday active board items_page queries return non-deleted items and omit soft-delete timestamps',
      },
    },
    constituent: {
      from: 'items_page',
      map: {
        external_id: 'id',
        entity_type: 'entity_type',
        name: 'name',
        email: 'email',
        phone: 'phone',
        org_name: 'organization',
        notes_summary: 'notes',
        source_updated_at: 'updated_at',
      },
      transforms: {
        email: 'normalizeEmail',
        tags: 'toStringArray',
        source_updated_at: 'isoTimestamp',
      },
      unmapped: {
        first_name:
          'Monday contact items store full display names in the primary item name column rather than split given names',
        last_name:
          'Monday contact items store full display names in the primary item name column rather than split family names',
        address_line1:
          'Monday board column values omit structured street line subfields by default',
        address_city: 'Monday board column values omit structured city subfields by default',
        address_state: 'Monday board column values omit structured state subfields by default',
        address_zip: 'Monday board column values omit structured postal code subfields by default',
      },
    },
  },
});
