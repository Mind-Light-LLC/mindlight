import React from 'react';

import CustomSelect from '@components/ui/CustomSelect';
import { modalInputStyle } from '../../styles';

import type { ToolkitFieldsProps } from '../types';

const MediaFields = ({ form, setForm }: ToolkitFieldsProps) => (
  <>
    <CustomSelect
      value={String(form.type ?? '')}
      onChange={(e) => setForm({ ...form, type: e.target.value })}
      style={modalInputStyle}
    >
      <option value="">SELECT TYPE</option>
      <option value="press_release">PRESS RELEASE</option>
      <option value="media_contact">MEDIA CONTACT</option>
      <option value="brand_asset">BRAND ASSET</option>
    </CustomSelect>
    <input
      required
      placeholder="TITLE / NAME"
      value={String(form.title ?? '')}
      onChange={(e) => setForm({ ...form, title: e.target.value.toUpperCase() })}
      style={modalInputStyle}
    />
    <textarea
      placeholder="CONTENT / DETAILS / URL"
      value={String(form.content_or_url ?? '')}
      onChange={(e) => setForm({ ...form, content_or_url: e.target.value })}
      style={{ ...modalInputStyle, minHeight: '100px', resize: 'none' }}
    />
  </>
);

export default MediaFields;
