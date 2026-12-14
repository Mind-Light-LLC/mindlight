import React from 'react';

import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

const StrategyFields = ({ form, setForm }: ToolkitFieldsProps) => (
  <>
    <input
      required
      placeholder="GOAL TITLE"
      value={String(form.goal_title ?? '')}
      onChange={(e) => setForm({ ...form, goal_title: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <textarea
      placeholder="DESCRIPTION"
      value={String(form.description ?? '')}
      onChange={(e) => setForm({ ...form, description: e.target.value })}
      style={{ ...modalInputStyle, minHeight: '100px', resize: 'none' }}
    />
    <DatePicker
      value={String(form.target_date ?? '')}
      onChange={(value) => setForm({ ...form, target_date: value })}
      style={modalInputStyle}
    />
    <CustomSelect
      value={String(form.priority ?? 'medium')}
      onChange={(e) => setForm({ ...form, priority: e.target.value })}
      style={modalInputStyle}
    >
      <option value="low">LOW PRIORITY</option>
      <option value="medium">MEDIUM PRIORITY</option>
      <option value="high">HIGH PRIORITY</option>
      <option value="urgent">URGENT</option>
    </CustomSelect>
  </>
);

export default StrategyFields;
