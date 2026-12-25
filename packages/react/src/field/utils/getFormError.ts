import type { Errors } from '../../internals/form-context/FormContext';

/**
 * Returns the `<Form>` error for the field, or `null` when it has none or the error is empty.
 */
export function getFormError(errors: Errors, name: string | undefined) {
  const formError = name && Object.hasOwn(errors, name) ? errors[name] : null;
  return (Array.isArray(formError) ? formError.length : formError) ? formError : null;
}
