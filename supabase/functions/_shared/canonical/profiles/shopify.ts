import type { ConnectorProfile, Transform } from '../profile.ts';

/**
 * Shopify: the orders export, and nothing else.
 *
 * One export, two objects, and two other Shopify files deliberately left on
 * inference. The refusals are the substance of this file rather than an
 * omission, so they are written down here instead of being re-litigated in six
 * weeks.
 *
 * ── Why the orders export earns a profile ────────────────────────────────────
 *
 * The columns are Shopify's, not the merchant's. The help page prints the list
 * under "The following table describes the format of the CSV file that will be
 * created when you export orders", and the export dialog offers only WHICH
 * orders, orders versus transaction histories, and a file format. There is no
 * way to choose, add, remove, reorder or rename a column, and no mention of
 * metafields or line item properties. That is the structural inverse of the
 * form tools in `forms.ts`, where the columns are the questions the nonprofit
 * wrote and a signature would identify one org rather than the tool.
 *
 * That earns a signature. It does NOT by itself say which headers belong in
 * one, and the first draft of this file got that step wrong in a way worth
 * writing down, because the reasoning is seductive.
 *
 * ── The signature names SHOPIFY, not "a store" ───────────────────────────────
 *
 * The first signature here was ['Lineitem quantity', 'Lineitem name',
 * 'Financial Status', 'Paid at'], defended on two true premises: every Shopify
 * store emits those four, and no other profile in this directory uses any of
 * them. Both are true. Neither is the property a signature needs.
 *
 * "Every Shopify store emits these" is not "only Shopify stores emit these".
 * "Absent from the 82 profiles we have authored" is not "absent from the
 * exports that exist". The gap between each pair is where another vendor's file
 * walks in.
 *
 * Squarespace walked in. Its Commerce orders export is in the Shopify CSV
 * lineage and carries all four as DEFAULT columns, at positions 3, 4, 17 and
 * 18 of the 47 its own help page prints. MEASURED against the live model, not
 * reasoned about: the two exports share 39 headers; the old signature made
 * `profileMatches(SHOPIFY_ORDERS, squarespaceOrders)` return true; and
 * `selectProfile` then resolved it to Shopify on coverage, 12 columns read
 * against Squarespace's 7, because this profile is greedier, not because it is
 * right. A fully refunded 125.00 GBP Dublin order landed as gift {amount: 125,
 * received_at: 2026-03-04, kind: 'other', source: 'shopify'}, with a
 * synthesized id, under Shopify's gap list, from a file Squarespace wrote.
 * The Squarespace profile deliberately creates NO gift from that file, and its
 * refusal was silently overruled.
 *
 * COVERAGE IS NOT A DEFENCE. `selectProfile` only reaches coverage among
 * profiles whose signatures ALL matched, so a profile that withholds a mapping
 * always loses to one that takes it. The signature is the only lever that
 * decides who is even in the contest, which is why the fix is here and not
 * there.
 *
 * So two of the four slots now carry headers Shopify prints and Squarespace
 * does not, chosen from the vendor tables rather than by feel. Shopify's table
 * has 70 rows, which is 77 headers in a real file (it prints "Phone" twice, and
 * the five line-tax pairs expand), and 38 of those 77 are absent from
 * Squarespace's 47. Two were picked out of the 38, because their failure modes
 * are unrelated. "Billing Province Name" is Shopify's address model showing
 * through, since Shopify prints the province CODE and the province NAME as two
 * columns where Squarespace prints one ("Billing Province"). "Accepts
 * Marketing" is a consent column with no Squarespace equivalent at all. An
 * impostor file would have to have copied both the dual-province quirk and the
 * consent column name. Both are read by this profile already, so the added
 * specificity costs no coverage, and neither carries any conditional wording on
 * the vendor page (see the gap on POS columns for the four that do).
 *
 * TWO rather than one, and the reason is measured. A Squarespace orders export
 * taken for a specific product carries the org's own form questions as extra
 * columns, so an org could name one of them after a discriminator by accident.
 * With one discriminator that would be enough to lose the file. With two it is
 * not: adding either name alone to the Squarespace 47 still resolves to
 * Squarespace, and only both at once flips it. Deleting any single column from
 * the Squarespace 47 never sends it here either, 0 of 47. The both-at-once case
 * is real, so it is in the gaps rather than talked out of existence.
 *
 * The remaining two slots are unchanged in spirit. "Lineitem name" says this is
 * the ORDERS export rather than Shopify's customer or product export. "Paid at"
 * fills the required `received_at`, so a file without it should fall back to
 * inference instead of being claimed and then yielding people with no orders.
 *
 * ── A Shopify order is a SALE, and this file never pretends otherwise ────────
 *
 * `kind` is the constant 'other', the same call `giving.ts` makes for Stripe
 * and Square, and for the same reason: the file records that money moved and
 * never what it was for. "Financial Status" is a payment state, "Source" is a
 * sales channel, and "Lineitem name" is whatever the merchant called the
 * product. Nobody gets `roles: donor` either. The canonical role set has no
 * value for a customer, and filing a t-shirt buyer as a donor is the most
 * expensive silent error in this sector.
 *
 * The constant is written as `default: 'other'` and NOT as a constant
 * transform over an empty `from`. That is not a style preference. `planField`
 * resolves `matchHeader([], headers)` to null, then looks for `default`, and
 * drops the field when there is none, so a constant transform never runs and
 * the field is silently absent from every record. Counted by walking the 82
 * shipped profiles rather than by grep: 122 field mappings carry `default:`,
 * and ZERO carry the `constant` transform. The first draft of this profile used
 * the transform and wrote no `kind` at all, which is why the count is measured
 * rather than assumed. (An earlier draft of this comment said 118. A text
 * search of the same directory returns 117 lines, because `default:` also
 * appears in prose and more than once per line. Neither number was the count of
 * field mappings, which is the thing the sentence claims. Counting objects
 * beats counting lines whenever the claim is about objects.)
 *
 * ── What this profile does NOT read, on purpose ──────────────────────────────
 *
 * THE SHOPIFY PAYMENTS PAYOUTS CSV. Refused, after being mapped and then
 * withdrawn. It is the settlement side of the same money the orders export
 * already records, so carrying both counts every sale twice, and its "Type"
 * column cannot be classified honestly: Shopify documents the value set only
 * as "Example: adjustment or refund", so every other literal in it would be a
 * guess, and `adjustment` covers chargebacks and reserve movements, which are
 * real cash leaving the balance and have no correct home in the `ledger_entry`
 * type enum. Its "Fee" and "Net" columns, the two a finance person most wants,
 * have no field on `ledger_entry` at all. A profile that classifies most rows
 * wrong is worse than no profile, because it claims authored certainty.
 *
 * THE CUSTOMER LIST EXPORT. Refused because Shopify's own artifacts disagree
 * about it. The help page table sits under "Description of the customer CSV
 * file" and is introduced as the "available CSV columns", never as the header
 * row the export writes; it names Total Spent and Total Orders and says both
 * are export-side only. The vendor-hosted template at
 * help.shopify.com/csv/customer_template.csv carries seventeen columns and
 * neither of those. Two vendor documents, two column sets, and neither is
 * stated to be the export header. That is the `forms.ts` error, so it waits
 * for a real export file.
 *
 * TRAPS AVOIDED, each from Shopify's own wording. "Billing Street" is "The
 * name of the street entered", while "Billing Address1" is "The full first
 * line of the billing address", so Address1 is taken and Street would drop the
 * house number. "Billing Province" is the code and "Billing Province Name" is
 * the name; a full export has both, so the spelled-out name wins. "Vendor" is
 * "The line item product vendor", the product supplier, not a payee, which is
 * what that word means in every accounting export in this directory, so it is
 * not mapped. "Tags" is "The tags associated with the order", not with the
 * customer, so it never becomes `person.tags`. "Subtotal" is documented as
 * before shipping and taxes and is therefore not the money that arrived.
 *
 * ── How verified ─────────────────────────────────────────────────────────────
 *
 * Every header below was read from the vendor column table at
 * help.shopify.com/en/manual/fulfillment/managing-orders/exporting-orders, and
 * the descriptions quoted above came back verbatim on a second read with
 * differently worded questions.
 *
 * The two new signature headers were read a THIRD time, with a question that
 * only asked what can be absent: "Which columns in the orders CSV can be ABSENT
 * from an export file (not merely empty)?" The answer named Outstanding
 * Balance, verbatim, plus the Employee / Location / Device ID block beside it,
 * plus the deprecated Payment Reference, and said in as many words that neither
 * Accepts Marketing nor Billing Province Name carries any conditional language.
 * A signature header that turns out to be optional makes the profile silently
 * inert, so it is worth a question of its own rather than an inference from a
 * table that does not mention it.
 *
 * The Squarespace side was read from
 * support.squarespace.com/hc/en-us/articles/206540677-Export-Commerce-orders,
 * whose "What's included in the export" section names all 47 columns. The
 * 39-shared / 38-Shopify-only / 8-Squarespace-only split quoted above is the
 * diff of those two published lists, computed rather than eyeballed.
 *
 * No real export file from a real store has been run through this yet. A first
 * live file is expected to correct wording, not structure.
 */

const MONEY: readonly Transform[] = [{ kind: 'money' }];
const DATE: readonly Transform[] = [{ kind: 'date' }];
const BOOL: readonly Transform[] = [{ kind: 'boolean' }];
const FIRST: readonly Transform[] = [{ kind: 'name_part', part: 'first' }];
const LAST: readonly Transform[] = [{ kind: 'name_part', part: 'last' }];

export const SHOPIFY_ORDERS: ConnectorProfile = {
  connector: 'shopify',
  exportName: 'Orders export',
  // Four columns, all printed in the vendor table, none of them carrying any
  // conditional wording there. The first two are the discriminators: Shopify
  // prints them and Squarespace's Commerce orders export does not, so a
  // Squarespace file no longer satisfies this signature. See the header for
  // what the previous signature did instead, and for why "no other profile
  // uses these headers" was the wrong test to have applied.
  //
  // Three of the four are READ below (consent_email, address_state,
  // received_at), so the added specificity is free: coverage on a genuine
  // Shopify file is unchanged at 14 columns. The fourth, "Lineitem name", is
  // signed on and deliberately not read, and is named in the gaps for it.
  signature: ['Accepts Marketing', 'Billing Province Name', 'Lineitem name', 'Paid at'],
  objects: [
    {
      object: 'person',
      // The order export carries no customer id column of any kind, so email
      // is the identity. See the gap about guest and point-of-sale orders.
      externalIdFrom: ['Email'],
      fields: [
        // "The first and last name from the customer's billing address, if
        // entered. Otherwise, the first and last name from the customer's
        // account." That fallback is what makes it better identity than
        // Shipping Name, and both columns are in every export, so it wins.
        { to: 'full_name', from: ['Billing Name', 'Shipping Name'] },
        { to: 'first_name', from: ['Billing Name', 'Shipping Name'], transforms: FIRST },
        { to: 'last_name', from: ['Billing Name', 'Shipping Name'], transforms: LAST },
        { to: 'email', from: ['Email'] },
        // Shopify prints "Phone" TWICE in its own column table, both times
        // described as the customer phone number. A CSV reader keeps one of
        // the two. Read anyway, because both occurrences are documented as the
        // same fact, and named in the gaps so the choice is not silent.
        { to: 'phone', from: ['Phone', 'Billing Phone', 'Shipping Phone'] },
        { to: 'address_line1', from: ['Billing Address1', 'Shipping Address1'] },
        { to: 'address_city', from: ['Billing City', 'Shipping City'] },
        {
          to: 'address_state',
          from: [
            'Billing Province Name',
            'Billing Province',
            'Shipping Province Name',
            'Shipping Province',
          ],
        },
        { to: 'address_postal', from: ['Billing Zip', 'Shipping Zip'] },
        { to: 'address_country', from: ['Billing Country', 'Shipping Country'] },
        // Carried so a "no" is never lost. A "yes" is consent to marketing
        // from the store, given at checkout, not permission to solicit.
        { to: 'consent_email', from: ['Accepts Marketing'], transforms: BOOL },
        // No `roles` default. See the header: a buyer is not a donor.
      ],
    },
    {
      object: 'gift',
      // "Id" is the order id and "Name" the order number as the admin shows
      // it. Id first because it is the stable machine identity.
      externalIdFrom: ['Id', 'Name'],
      fields: [
        // "The total cost of the order", which is what the customer paid and
        // what reached the store. Not "Subtotal", which the vendor documents
        // as before shipping and taxes and which therefore never arrived.
        { to: 'amount', from: ['Total'], transforms: MONEY },
        // "The date when the payment was captured for the order." NOT a
        // fallback to "Created at": binding is per file, both columns exist in
        // every export so Paid at would always win anyway, and an unpaid or
        // authorized-but-not-captured order has a blank Paid at and is
        // rejected by name rather than dated from when the customer checked
        // out.
        { to: 'received_at', from: ['Paid at'], transforms: DATE },
        { to: 'currency', from: ['Currency'] },
        { to: 'payment_method', from: ['Payment Method'] },
        // The same column `person` uses as its external id, which is the
        // model linking rule. Without it the import produces customers and
        // orders that are not connected to each other.
        { to: 'person_id', from: ['Email'] },
        // A constant, written the only way this model writes one.
        { to: 'kind', from: [], default: 'other' },
        // fee_amount, net_amount and deductible_amount are deliberately
        // absent. See the gaps: the fees are not in this file, and a zero
        // deductible would be a wrong number on a store that sells a donation.
      ],
    },
  ],
  knownGaps: [
    'A refunded or canceled order keeps its full Total here and reads as money the organization kept. Shopify leaves the original row in place and changes Financial Status instead, putting the amount in Refunded Amount. Neither column is read, because a gift in this model has no field for a reversal and inventing one would be worse than saying so. Financial Status, Refunded Amount and Canceled at all ride along in the residue. Filter the export to Financial Status "paid" with an empty Refunded Amount before importing, or reconcile afterwards.',
    'Amount is the order Total, which includes sales tax and shipping. Sales tax collected is money owed to a state, not revenue the organization kept, so a Shopify import must not be read as contributed revenue. Taxes and Shipping ride along in the residue so the split can be made after import. Currency is documented as the store base currency at the time of the order, so on a store selling in more than one currency it does not say what the buyer was charged.',
    'Shopify fees are not in this export at all, so the fee and the net are left empty rather than derived. Total minus Refunded Amount is arithmetic this file never states. The tax-deductible portion is left empty too, rather than set to zero: a store that sells a donation product would otherwise carry a wrong number on a receipt.',
    'Every order lands as kind "other", which is how this model marks money whose purpose is unknown, and nobody is filed as a donor. Nothing in the file says what was bought or why: Financial Status is a payment state, Source is a sales channel, and Lineitem name is merchant-written product text. Re-classify after import.',
    'An order with more than one product occupies more than one row. Shopify says the extra items appear on separate lines and that many fields are left blank on them, without saying which, so both shapes were measured. Where the extra rows are blank they produce no order, because Total and Paid at are empty and both are required, and each one is listed with that reason; they still produce an empty person, and every such person carries the same made-up id, so a whole file of them collapses onto a single empty record. Where the extra rows instead repeat the order columns, each one carries the same order id and they collapse onto one order of the right amount. Either way, never add Total up across the rows of this file: a three-item order would count three times.',
    'The order export carries no customer id column, so the email is both the person identity and the link from the order to the person. A point-of-sale or guest order with no email gets a made-up id, is not linked to its order, and becomes a new person if a corrected file is imported later.',
    'Shopify documents no date format for Paid at. A value carrying a time and a UTC offset reads as an exact instant. A bare numeric date, which is what a file that has been through a spreadsheet tends to carry, is read US style with the month first, because Shopify is a US vendor and the page offers no other evidence. On a file where that is wrong, every date on or before the 12th of a month moves. Separately, Shopify prints Phone twice in its own column table, both times as the customer phone number, and a CSV reader keeps one of them.',
    "THE RISK THAT COSTS MONEY IS A FILE THIS PROFILE CLAIMS AND SHOULD NOT, not a file it misses. Squarespace's Commerce orders export is in the same CSV lineage and shares 39 headers with this one, and an earlier version of this profile claimed it and booked the money as Shopify revenue. Two of the four signature columns, Accepts Marketing and Billing Province Name, are now there to stop that: Shopify prints both and Squarespace prints neither. If your file came out of some other store platform that copied Shopify's CSV, check the source before trusting anything on this screen. Big Cartel publishes no column list at all, so it has not been checked either way.",
    'THERE IS ONE WAY LEFT FOR A SQUARESPACE FILE TO REACH THIS PROFILE, and it was measured rather than argued away. A Squarespace orders export taken for a specific product carries the store\'s own checkout form questions as extra columns, headed by whatever the org typed. If an org has named one form field "Accepts Marketing" AND another "Billing Province Name", both discriminators are satisfied by text the org wrote and the file lands here. One of the two is not enough, which is why there are two. If you see a Shopify import from a store you run on Squarespace, that is this case, and renaming either form field fixes it.',
    'Four of Shopify\'s columns are not in every file, and none of them is in the signature. Outstanding Balance, in Shopify\'s words, "only displays if you have the POS sales channel installed on your store", and Employee, Location and Device ID are the rest of that point-of-sale block. Payment Reference is documented as deprecated. Nothing here reads any of the five. Shopify does not otherwise say which columns are unconditional.',
    'If Shopify ever renames Accepts Marketing or Billing Province Name, this profile stops claiming the orders export and the importer falls back to reading your column names directly. That is a worse import, not a wrong one, and it is the direction this trade was chosen in. Lineitem name is in the signature and is not read: it is there to say that this is the orders export rather than the customer or product export, and its contents are merchant-written product text, which the gap above already explains is not a purpose. It rides through verbatim. The Shopify Payments payouts CSV is not read at all: it is the settlement side of this same money, and importing both would count every sale twice.',
  ],
};

export const SHOPIFY_PROFILES: readonly ConnectorProfile[] = [SHOPIFY_ORDERS];
