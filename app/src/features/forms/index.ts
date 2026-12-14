/**
 * Public surface of the forms feature. Import from `@features/forms` only;
 * deep imports are blocked by the structure gate.
 */
export { default as PublicFormPage } from './PublicFormPage';
export {
  FormDescriptorFields,
  findMissingRequired,
  type FormAnswers,
  type FormDescriptorFieldsProps,
} from './FormDescriptorFields';
