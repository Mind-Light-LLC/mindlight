import React from 'react';

import DatePicker from '@components/ui/DatePicker';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

const OutputsFields = ({ form, setForm }: ToolkitFieldsProps) => (
  <>
    <input
      required
      placeholder="METRIC NAME"
      value={String(form.metric_name ?? '')}
      onChange={(e) => setForm({ ...form, metric_name: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <div style={{ display: 'flex', gap: '1rem' }}>
      <input
        type="number"
        placeholder="VALUE"
        value={String(form.value ?? '')}
        onChange={(e) => setForm({ ...form, value: e.target.value })}
        style={modalInputStyle}
      />
      <input
        placeholder="UNIT"
        value={String(form.unit ?? '')}
        onChange={(e) => setForm({ ...form, unit: e.target.value.toUpperCase() })}
        style={modalInputStyle}
      />
    </div>
    <DatePicker
      value={String(form.recorded_date ?? '')}
      onChange={(value) => setForm({ ...form, recorded_date: value })}
      style={modalInputStyle}
    />
  </>
);

export default OutputsFields;
