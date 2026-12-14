import Checkbox from '@components/ui/Checkbox';
import { CurrencySelect } from '@components/ui/CurrencySelect';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import Input from '@components/ui/Input';
import type { GrantChoice, SetupFields } from './types';

interface Props {
  fields: SetupFields;
  grants: readonly GrantChoice[];
  disabled: boolean;
  brandError: boolean;
  configuredLogoAvailable?: boolean;
  hasLogoUpload?: boolean;
  onChange(fields: SetupFields): void;
  onPrepare(): void;
  onFile(file: File | null): void;
}
const update = (fields: SetupFields, onChange: Props['onChange'], patch: Partial<SetupFields>) =>
  onChange({ ...fields, ...patch });

export function GrantReportSetup({
  fields,
  grants,
  disabled,
  brandError,
  configuredLogoAvailable = false,
  hasLogoUpload = false,
  onChange,
  onPrepare,
  onFile,
}: Props) {
  const ready = Boolean(
    fields.grantId &&
    fields.periodStart &&
    fields.periodEnd &&
    fields.periodStart <= fields.periodEnd &&
    fields.recipient.trim() &&
    fields.preparer.trim() &&
    fields.reviewer.trim() &&
    fields.currency.trim() &&
    fields.awardConfirmed &&
    fields.currencyConfirmed &&
    (!brandError || fields.fallbackBrandConfirmed) &&
    (!configuredLogoAvailable || fields.useConfiguredLogo || fields.omitLogo || hasLogoUpload),
  );
  return (
    <section aria-label="Create grant report" className="grant-report-setup">
      <h2>Create a grant report</h2>
      <p>
        Choose one awarded grant. Mind Light will capture its current records into an editable draft
        for review.
      </p>
      {!grants.length ? (
        <p role="status">No awarded grants are available for this organization.</p>
      ) : (
        <label>
          Awarded grant
          <CustomSelect
            aria-label="Awarded grant"
            disabled={disabled}
            value={fields.grantId}
            onChange={(event) =>
              update(fields, onChange, {
                grantId: event.target.value,
                periodStart: '',
                periodEnd: '',
                recipient: '',
                dueOn: '',
                awardConfirmed: false,
                currencyConfirmed: false,
                recipientRequirementsConfirmed: false,
                activities: '',
                challenges: '',
              })
            }
          >
            <option value="">Choose an awarded grant</option>
            {grants.map((grant) => (
              <option key={grant.id} value={grant.id}>
                {grant.title}
                {grant.funder ? ` · ${grant.funder}` : ''}
              </option>
            ))}
          </CustomSelect>
        </label>
      )}
      <div className="grant-report-grid">
        <label>
          Report period starts
          <DatePicker
            aria-label="Report period starts"
            disabled={disabled}
            value={fields.periodStart}
            onChange={(periodStart) => update(fields, onChange, { periodStart })}
          />
        </label>
        <label>
          Report period ends
          <DatePicker
            aria-label="Report period ends"
            disabled={disabled}
            value={fields.periodEnd}
            onChange={(periodEnd) => update(fields, onChange, { periodEnd })}
          />
        </label>
        <Input
          label="Recipient"
          disabled={disabled}
          value={fields.recipient}
          onChange={(event) =>
            update(fields, onChange, {
              recipient: event.target.value,
              recipientRequirementsConfirmed: false,
            })
          }
        />
        <label>
          Due date (optional)
          <DatePicker
            aria-label="Due date (optional)"
            disabled={disabled}
            value={fields.dueOn}
            onChange={(dueOn) => update(fields, onChange, { dueOn })}
          />
        </label>
        <Input
          label="Prepared by"
          disabled={disabled}
          value={fields.preparer}
          onChange={(event) => update(fields, onChange, { preparer: event.target.value })}
        />
        <Input
          label="Requested reviewer"
          disabled={disabled}
          value={fields.reviewer}
          onChange={(event) => update(fields, onChange, { reviewer: event.target.value })}
        />
        <label>
          Reporting currency
          <CurrencySelect
            aria-label="Reporting currency"
            disabled={disabled}
            value={fields.currency}
            onChange={(currency) =>
              update(fields, onChange, { currency, currencyConfirmed: false })
            }
          />
          <span>
            The first grant workflow supports a declared two-decimal ISO currency. It does not
            convert money.
          </span>
        </label>
      </div>
      <label>
        Activities
        <textarea
          aria-label="Activities"
          disabled={disabled}
          value={fields.activities}
          onChange={(event) => update(fields, onChange, { activities: event.target.value })}
        />
      </label>
      <label>
        Challenges
        <textarea
          aria-label="Challenges"
          disabled={disabled}
          value={fields.challenges}
          onChange={(event) => update(fields, onChange, { challenges: event.target.value })}
        />
      </label>
      <div className="grant-report-checks">
        <label>
          <Checkbox
            checked={fields.awardConfirmed}
            disabled={disabled}
            aria-label="This is an awarded grant."
            onChange={(event) => update(fields, onChange, { awardConfirmed: event.target.checked })}
          />{' '}
          This is an awarded grant.
        </label>
        <label>
          <Checkbox
            checked={fields.currencyConfirmed}
            disabled={disabled}
            aria-label="All included money uses this currency."
            onChange={(event) =>
              update(fields, onChange, { currencyConfirmed: event.target.checked })
            }
          />{' '}
          All included money uses this currency.
        </label>
        <label>
          <Checkbox
            checked={fields.recipientRequirementsConfirmed}
            disabled={disabled}
            aria-label="I reviewed the recipient instructions."
            onChange={(event) =>
              update(fields, onChange, { recipientRequirementsConfirmed: event.target.checked })
            }
          />{' '}
          I reviewed the recipient instructions.
        </label>
      </div>
      <p>
        This is an internal management draft until a recipient or accountant confirms the applicable
        format.
      </p>
      {brandError && (
        <label>
          <Checkbox
            checked={fields.fallbackBrandConfirmed}
            disabled={disabled}
            aria-label="Use the displayed default report colors."
            onChange={(event) =>
              update(fields, onChange, { fallbackBrandConfirmed: event.target.checked })
            }
          />{' '}
          Use the displayed default report colors. Organization branding could not be loaded.
        </label>
      )}
      {configuredLogoAvailable && (
        <label>
          <Checkbox
            checked={fields.useConfiguredLogo}
            disabled={disabled}
            aria-label="Include the configured organization logo."
            onChange={(event) => {
              update(fields, onChange, {
                useConfiguredLogo: event.target.checked,
                omitLogo: false,
              });
              if (event.target.checked) onFile(null);
            }}
          />{' '}
          Include the configured organization logo.
        </label>
      )}
      <label>
        Upload a report logo (PNG or JPEG)
        <input
          aria-label="Upload a report logo (PNG or JPEG)"
          type="file"
          accept="image/png,image/jpeg"
          disabled={disabled}
          onChange={(event) => {
            onFile(event.target.files?.[0] ?? null);
            update(fields, onChange, { useConfiguredLogo: false, omitLogo: false });
          }}
        />
      </label>
      <label>
        <Checkbox
          checked={fields.omitLogo}
          disabled={disabled}
          aria-label="Create this report without a logo."
          onChange={(event) => {
            update(fields, onChange, { omitLogo: event.target.checked, useConfiguredLogo: false });
            if (event.target.checked) onFile(null);
          }}
        />{' '}
        Create this report without a logo.
      </label>
      <button type="button" disabled={disabled || !ready} onClick={onPrepare}>
        Prepare draft for review
      </button>
    </section>
  );
}
