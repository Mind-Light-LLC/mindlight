import React from 'react';

import BoardFields from './BoardFields';
import GrantsFields from './GrantsFields';
import MediaFields from './MediaFields';
import OutputsFields from './OutputsFields';
import SocialFields from './SocialFields';
import StrategyFields from './StrategyFields';
import VolunteersFields from './VolunteersFields';
import type { ToolkitModalFormFieldsProps } from '../types';

const ToolkitModalFormFields = ({
  type,
  form,
  setForm,
  volunteers,
}: ToolkitModalFormFieldsProps) => {
  switch (type) {
    case 'strategy':
      return <StrategyFields form={form} setForm={setForm} />;
    case 'social':
      return <SocialFields form={form} setForm={setForm} />;
    case 'media':
      return <MediaFields form={form} setForm={setForm} />;
    case 'board':
      return <BoardFields form={form} setForm={setForm} />;
    case 'grants':
      return <GrantsFields form={form} setForm={setForm} />;
    case 'outputs':
      return <OutputsFields form={form} setForm={setForm} />;
    case 'volunteers':
      return <VolunteersFields form={form} setForm={setForm} {...volunteers} />;
    default:
      return null;
  }
};

export default ToolkitModalFormFields;
