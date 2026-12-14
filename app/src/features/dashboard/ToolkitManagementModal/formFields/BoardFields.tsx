import React from 'react';

import DatePicker from '@components/ui/DatePicker';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

const BoardFields = ({ form, setForm }: ToolkitFieldsProps) => (
  <>
    <input
      required
      placeholder="MEMBER NAME"
      value={String(form.member_name ?? '')}
      onChange={(e) => setForm({ ...form, member_name: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <input
      required
      placeholder="ROLE (E.G. CHAIR)"
      value={String(form.role_title ?? '')}
      onChange={(e) => setForm({ ...form, role_title: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <input
      type="email"
      placeholder="EMAIL ADDRESS"
      value={String(form.email ?? '')}
      onChange={(e) => setForm({ ...form, email: e.target.value })}
      style={modalInputStyle}
    />
    <DatePicker
      value={String(form.term_end ?? '')}
      onChange={(value) => setForm({ ...form, term_end: value })}
      style={modalInputStyle}
    />
  </>
);

export default BoardFields;
