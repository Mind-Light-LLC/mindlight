/**
 * Bloomerang, as a connector spec.
 *
 * The first real spec driven through the `rest_api_key` transport runtime, and
 * the reason it exists: the shipped adapter requested `constituents?take=100`
 * and `transactions?take=100` once each and stopped, so an org with 4,000
 * donors synced 100 of them and the screen looked fine. Pledges did the same at
 * `take=200`. The paging declared here is what `fetchAll` walks instead.
 *
 * Source paths were read off the live mappers (`mapBloomerangTransaction`,
 * `mapBloomerangPledge`, and the constituent mapping in `BloomerangAdapter`),
 * not guessed from vendor docs. Where the adapter genuinely carries no value,
 * the field says so under `unmapped` rather than staying silent, per the
 * completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

export const bloomerangSpec = defineConnector({
  slug: 'bloomerang',
  name: 'Bloomerang',
  vendor: 'Bloomerang',
  transport: 'rest_api_key',
  // Name only. The per-org key itself lives encrypted on
  // `integration_connectors` and is resolved by `BaseAdapter.getCredentials`.
  credentials: ['BLOOMERANG_API_KEY'],
  endpoints: {
    // Bloomerang v2 pages every list with skip/take. A full page means there is
    // probably another one; the runtime walks until a short page.
    constituents: {
      path: 'constituents',
      page: { style: 'offset', param: 'skip', sizeParam: 'take', size: 100 },
      itemsPath: 'Results',
      since: 'lastModified',
    },
    transactions: {
      path: 'transactions',
      page: { style: 'offset', param: 'skip', sizeParam: 'take', size: 100 },
      itemsPath: 'Results',
      since: 'lastModified',
    },
    pledges: {
      path: 'pledges',
      page: { style: 'offset', param: 'skip', sizeParam: 'take', size: 200 },
      itemsPath: 'Results',
      since: 'lastModified',
    },
  },
  entities: {
    constituent: {
      from: 'constituents',
      map: {
        external_id: 'Id',
        entity_type: 'Type',
        first_name: 'FirstName',
        last_name: 'LastName',
        name: 'FullName',
        email: 'PrimaryEmail.Value',
        phone: 'PrimaryPhoneNumber.Value',
        address_line1: 'PrimaryAddress.Street',
        address_city: 'PrimaryAddress.City',
        address_state: 'PrimaryAddress.State',
        address_zip: 'PrimaryAddress.PostalCode',
        source_updated_at: 'LastModifiedDate',
      },
      unmapped: {
        org_name:
          "an organization's name arrives in FullName, already mapped to name; Bloomerang has no separate org-name field",
        notes_summary:
          'notes live on the per-constituent notes endpoint and would cost one extra request per record',
        tags: 'group membership sits on a separate Bloomerang endpoint, not on the constituent list record',
      },
    },
    gift: {
      from: 'transactions',
      map: {
        external_id: 'Id',
        // Where the gift's money lives; `transforms` below gives its unit.
        amount: 'Amount',
        // The adapter preserves created_at = Date until consumers migrate to
        // received_date; both deliberately read the same source field.
        created_at: 'Date',
        received_date: 'Date',
        payment_method: 'Method',
        // First designation feeds the flat columns; mapBloomerangTransaction
        // keeps the whole Designations list alongside so splits are not lost.
        fund: 'Designations.0.Fund.Name',
        campaign: 'Designations.0.Campaign.Name',
        appeal: 'Designations.0.Appeal.Name',
        // The donor link. First of the coalesce mapBloomerangTransaction
        // actually reads: AccountId ?? ConstituentId. Bloomerang names the
        // constituent `AccountId` on a transaction and `Id` on the
        // constituent record, so the two sides join without translation. A
        // record carrying only ConstituentId lands unattributed, because a
        // spec `map` reads one path and the registry has no coalesce
        // transform; that is the mapper's fallback, recorded rather than
        // claimed.
        constituent_external_id: 'AccountId',
      },
      transforms: {
        // Bloomerang sends decimal dollars in `Amount`, which
        // `mapBloomerangTransaction` keeps through `money()`, and dollars are
        // the canonical unit (see `transforms.ts`).
        amount: 'parseAmount',
      },
      unmapped: {
        currency:
          'Bloomerang sends no currency field on transactions; rows default to USD downstream',
        status:
          'the transactions feed returns settled entries only, so the adapter records every row as completed',
        deductible_amount:
          'Bloomerang reports NonDeductibleAmount instead; deriving the deductible figure belongs in a mapper',
        deposited_amount:
          'no bank-deposit figure exists on the transaction list record; deposits live in Bloomerang reports',
        source_updated_at:
          'the transaction list record carries no last-modified stamp; freshness rides on the constituent feed',
        recurring_series_id:
          'a Bloomerang recurring schedule is its own transaction type rather than a series id on each gift',
      },
    },
  },
  // Mirrors PROVIDER_DEFINITIONS.bloomerang; the requests are built by
  // `writeMappers.ts` and executed by `BloomerangAdapter.writeRecord`.
  writeOperations: ['create_constituent', 'record_gift'],
});
