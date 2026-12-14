/**
 * One mapping entry per importable field: the CSV header the org bound to it.
 * Keys mirror `mappingFields.ts`, which is the single declaration of what a
 * donor file can carry and which side of the import each column feeds.
 */
export interface DonorImportMapping {
  donor_name?: string;
  first_name?: string;
  last_name?: string;
  org_name?: string;
  donor_email?: string;
  email_work?: string;
  email_alternate?: string;
  phone?: string;
  constituent_id?: string;
  entity_type?: string;
  tags?: string;
  address_line1?: string;
  address_line2?: string;
  address_city?: string;
  address_state?: string;
  address_zip?: string;
  address_country?: string;
  amount?: string;
  created_at?: string;
  source_gift_id?: string;
  campaign?: string;
  fund?: string;
  appeal?: string;
  gift_type?: string;
  payment_method?: string;
  check_number?: string;
  deductible_amount?: string;
  tribute_name?: string;
  received_date?: string;
  deposit_date?: string;
  message?: string;
}
