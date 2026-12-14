/**
 * What a donor CSV can carry, and which side of the import each column feeds.
 *
 * An export from Bloomerang, DonorPerfect, Little Green Light or NPSP is one
 * flat row per GIFT that repeats the CONSTITUENT on every row. Two different
 * records are interleaved in one file, and the importer used to keep five
 * columns of it: name, email, amount, date, campaign. Everything else, the
 * address the org mails appeals to, the constituent id that makes a re-export
 * stable, the fund the gift was restricted to, was parsed and dropped.
 *
 * That was not a schema limit. `crm_contacts` already carries the full postal
 * address, phone, tags, entity type and the LGL / Salesforce constituent ids,
 * and `donations` already carries fund, appeal, gift type, check number,
 * tribute, and deductible amount. The schema was ahead of the importer.
 *
 * `side` is what makes one flat row become two records: `contact` columns
 * describe the person and are upserted once per donor, `gift` columns describe
 * the transaction and are written per row.
 */

export type MappingSide = 'contact' | 'gift';

export interface MappingField {
  key: string;
  label: string;
  side: MappingSide;
  required?: boolean;
  /** Lowercased header fragments that auto-map this field. Order matters: first match wins. */
  autoMatch?: readonly string[];
  /** Shown under the label when the column's purpose is not obvious from its name. */
  hint?: string;
}

export const MAPPING_FIELDS: readonly MappingField[] = [
  // ---- Who gave -----------------------------------------------------------
  {
    key: 'donor_name',
    label: 'Donor Name',
    side: 'contact',
    autoMatch: [
      'full name',
      'donor name',
      'constituent name',
      'bidder name',
      'guest name',
      'employee name',
      'name',
    ],
  },
  {
    key: 'first_name',
    label: 'First Name',
    side: 'contact',
    autoMatch: [
      'name - first name',
      'employee first name',
      'bidder first name',
      'first name',
      'firstname',
      'given name',
    ],
  },
  {
    key: 'last_name',
    label: 'Last Name',
    side: 'contact',
    autoMatch: [
      'name - last name',
      'employee last name',
      'bidder last name',
      'last name',
      'lastname',
      'surname',
      'family name',
    ],
  },
  {
    key: 'org_name',
    label: 'Organization Name',
    side: 'contact',
    hint: 'For company, foundation and DAF donors.',
    autoMatch: [
      'employer name',
      'matching company',
      'organization name',
      'organisation name',
      'company name',
      'company',
      'employer',
    ],
  },
  {
    key: 'donor_email',
    label: 'Email',
    side: 'contact',
    hint: 'Matching key. A gift whose email matches an existing donor joins that donor.',
    autoMatch: [
      'primary email',
      'bidder email',
      'guest email',
      'employee email',
      'donor email',
      'email address',
      'home email',
      'email',
    ],
  },
  {
    key: 'email_work',
    label: 'Work Email',
    side: 'contact',
    autoMatch: ['work email', 'business email', 'office email'],
  },
  {
    key: 'email_alternate',
    label: 'Alternate Email',
    side: 'contact',
    autoMatch: ['alternate email', 'alternative email', 'other email', 'secondary email'],
  },
  { key: 'phone', label: 'Phone', side: 'contact', autoMatch: ['phone', 'telephone', 'mobile'] },
  {
    key: 'constituent_id',
    label: 'Constituent ID (from your CRM)',
    side: 'contact',
    hint: 'Keeps a donor stable across re-exports even when their email changes.',
    autoMatch: [
      'origin id',
      'bidder id',
      'paddle number',
      'employee id',
      'constituent id',
      'contact id',
      'donor id',
      'account id',
    ],
  },
  {
    key: 'entity_type',
    label: 'Donor Type',
    side: 'contact',
    hint: 'Individual, organization, foundation.',
    autoMatch: ['constituent type', 'donor type', 'entity type', 'record type'],
  },
  { key: 'tags', label: 'Tags', side: 'contact', autoMatch: ['tags', 'groups', 'segments'] },

  // ---- Where they are -----------------------------------------------------
  {
    key: 'address_line1',
    label: 'Address Line 1',
    side: 'contact',
    autoMatch: ['address line 1', 'address 1', 'street address', 'address'],
  },
  {
    key: 'address_line2',
    label: 'Address Line 2',
    side: 'contact',
    autoMatch: ['address line 2', 'address 2', 'suite', 'apt'],
  },
  { key: 'address_city', label: 'City', side: 'contact', autoMatch: ['city', 'town'] },
  {
    key: 'address_state',
    label: 'State / Province',
    side: 'contact',
    autoMatch: ['state', 'province', 'region'],
  },
  {
    key: 'address_zip',
    label: 'Postal Code',
    side: 'contact',
    autoMatch: ['zip', 'postal code', 'postcode'],
  },
  { key: 'address_country', label: 'Country', side: 'contact', autoMatch: ['country'] },

  // ---- What they gave -----------------------------------------------------
  {
    key: 'amount',
    label: 'Amount',
    side: 'gift',
    required: true,
    autoMatch: [
      'total amount of gift',
      'company match amount',
      'paddle raise amount',
      'winning bid',
      'gross amount',
      'match amount',
      'gift amount',
      'amount',
      'total',
    ],
  },
  {
    key: 'created_at',
    label: 'Gift Date',
    side: 'gift',
    autoMatch: [
      'date of gift',
      'disbursement date',
      'match date',
      'event date',
      'gift date',
      'date received',
      'transaction date',
      'date',
    ],
  },
  {
    key: 'source_gift_id',
    label: 'Gift ID (from your CRM)',
    side: 'gift',
    hint: 'The most reliable way to re-import without duplicating.',
    autoMatch: [
      'paybee transaction id',
      'benevity transaction id',
      'cybergrants match id',
      'match reference id',
      'corporate match id',
      'gift id',
      'transaction id',
      'opportunity id',
      'payment id',
    ],
  },
  {
    key: 'campaign',
    label: 'Campaign',
    side: 'gift',
    autoMatch: ['event name', 'gala name', 'campaign'],
  },
  {
    key: 'fund',
    label: 'Fund',
    side: 'gift',
    hint: 'What the gift was restricted to.',
    autoMatch: [
      'impact area',
      'program designation',
      'cause name',
      'auction item',
      'fund',
      'designation',
      'restriction',
    ],
  },
  { key: 'appeal', label: 'Appeal', side: 'gift', autoMatch: ['appeal', 'solicitation'] },
  {
    key: 'gift_type',
    label: 'Gift Type',
    side: 'gift',
    hint: 'Gift, pledge, installment, soft credit, in kind.',
    // "Payment type" is how the money moved (cash, check, card), not what kind
    // of gift it was; LGL exports both columns side by side.
    autoMatch: ['gift type', 'type'],
  },
  {
    key: 'payment_method',
    label: 'Payment Method',
    side: 'gift',
    autoMatch: ['payment method', 'payment type', 'method', 'tender'],
  },
  {
    key: 'check_number',
    label: 'Check Number',
    side: 'gift',
    autoMatch: ['check number', 'cheque number', 'check no'],
  },
  {
    key: 'deductible_amount',
    label: 'Tax Deductible Amount',
    side: 'gift',
    hint: 'When it differs from the gift amount, as at a benefit event.',
    autoMatch: ['deductible amount', 'tax deductible', 'deductible'],
  },
  {
    key: 'tribute_name',
    label: 'In Honor / In Memory Of',
    side: 'gift',
    autoMatch: ['tribute', 'in honor of', 'in memory of', 'honoree'],
  },
  {
    key: 'received_date',
    label: 'Date Received',
    side: 'gift',
    hint: 'When the gift arrived, if your CRM tracks it apart from the gift date.',
    autoMatch: ['date received', 'received date', 'post date'],
  },
  {
    key: 'deposit_date',
    label: 'Deposit Date',
    side: 'gift',
    autoMatch: ['deposit date', 'deposited'],
  },
  {
    key: 'message',
    label: 'Note',
    side: 'gift',
    autoMatch: ['note', 'notes', 'comment', 'message', 'memo'],
  },
];

export const CONTACT_FIELDS = MAPPING_FIELDS.filter((f) => f.side === 'contact');
export const GIFT_FIELDS = MAPPING_FIELDS.filter((f) => f.side === 'gift');

/** Every mapping key that carries an email address, primary first. */
export const EMAIL_FIELD_KEYS = ['donor_email', 'email_work', 'email_alternate'] as const;

/**
 * Best-effort header auto-mapping. Longer `autoMatch` fragments are tried
 * before shorter ones across the WHOLE field set, so a header reading
 * "Work Email" binds to Work Email rather than to Email, which a per-field
 * loop in declaration order would get wrong.
 */
export function autoMapHeaders(headers: readonly string[]): Record<string, string> {
  const candidates = MAPPING_FIELDS.flatMap((field) =>
    (field.autoMatch ?? []).map((fragment) => ({ key: field.key, fragment })),
  ).sort((a, b) => b.fragment.length - a.fragment.length);

  const mapping: Record<string, string> = {};
  const takenHeaders = new Set<string>();

  for (const { key, fragment } of candidates) {
    if (mapping[key]) continue;
    const header = headers.find(
      (h) => !takenHeaders.has(h) && h.trim().toLowerCase().includes(fragment),
    );
    if (header) {
      mapping[key] = header;
      takenHeaders.add(header);
    }
  }
  return mapping;
}
