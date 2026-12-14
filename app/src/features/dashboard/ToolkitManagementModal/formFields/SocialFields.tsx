import React from 'react';

import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import TimePicker from '@components/ui/TimePicker';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

/** Splits a "YYYY-MM-DDTHH:mm" value into its date and time parts for the pickers. */
const splitScheduledDate = (scheduledDate: string) => {
  const [datePart = '', timePart = ''] = scheduledDate.split('T');
  return { datePart, timePart };
};

const SocialFields = ({ form, setForm }: ToolkitFieldsProps) => {
  const { datePart, timePart } = splitScheduledDate(String(form.scheduled_date ?? ''));

  return (
    <>
      <CustomSelect
        value={String(form.platform ?? '')}
        onChange={(e) => setForm({ ...form, platform: e.target.value })}
        style={modalInputStyle}
      >
        <option value="">SELECT PLATFORM</option>
        <option value="instagram">INSTAGRAM</option>
        <option value="twitter">TWITTER / X</option>
        <option value="linkedin">LINKEDIN</option>
        <option value="facebook">FACEBOOK</option>
      </CustomSelect>
      <input
        placeholder="CAMPAIGN NAME"
        value={String(form.campaign_name ?? '')}
        onChange={(e) => setForm({ ...form, campaign_name: e.target.value.toUpperCase() })}
        style={modalInputStyle}
      />
      <textarea
        placeholder="CONTENT DRAFT"
        value={String(form.content_draft ?? '')}
        onChange={(e) => setForm({ ...form, content_draft: e.target.value })}
        style={{ ...modalInputStyle, minHeight: '100px', resize: 'none' }}
      />
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <DatePicker
          value={datePart}
          onChange={(value) => setForm({ ...form, scheduled_date: `${value}T${timePart}` })}
          style={{ flex: 1 }}
        />
        <TimePicker
          value={timePart}
          onChange={(value) => setForm({ ...form, scheduled_date: `${datePart}T${value}` })}
          style={{ flex: 1 }}
        />
      </div>
    </>
  );
};

export default SocialFields;
