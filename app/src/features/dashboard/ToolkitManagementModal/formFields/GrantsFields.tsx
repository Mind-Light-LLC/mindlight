import React from 'react';

import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

const GrantsFields = ({ form, setForm }: ToolkitFieldsProps) => (
  <>
    <input
      required
      placeholder="FUNDER NAME"
      value={String(form.funder_name ?? '')}
      onChange={(e) => setForm({ ...form, funder_name: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <input
      type="number"
      placeholder="AMOUNT REQUESTED ($)"
      value={String(form.amount_requested ?? '')}
      onChange={(e) => setForm({ ...form, amount_requested: e.target.value })}
      style={modalInputStyle}
    />
    <DatePicker
      value={String(form.deadline ?? '')}
      onChange={(value) => setForm({ ...form, deadline: value })}
      style={modalInputStyle}
    />
    <CustomSelect
      value={String(form.status ?? 'prospect')}
      onChange={(e) => setForm({ ...form, status: e.target.value })}
      style={modalInputStyle}
    >
      <option value="prospect">PROSPECT</option>
      <option value="applied">APPLIED</option>
      <option value="awarded">AWARDED</option>
      <option value="declined">DECLINED</option>
    </CustomSelect>
  </>
);

export default GrantsFields;
