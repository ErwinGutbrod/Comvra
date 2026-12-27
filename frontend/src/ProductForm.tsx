import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import { createProduct, type FieldErrors, type Product, type SaveResult } from './api.ts';
import type { Announce } from './PagedList.tsx';
import { checkProduct, type ProductTexts } from './productRules.ts';

const fieldNames = ['sku', 'name', 'description'] as const;

const savingText = 'Saving…';
const unknownText =
  "The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice.";
const rejectedText = 'The product was not saved. Check the values and try again.';
const earlierAttemptText = 'Your earlier attempt may have saved it.';

type Props = {
  announce: Announce;
  onSaved: (product: Product) => void;
  // `mayHaveSaved` is true after a save with an unknown result.
  onCancel: (mayHaveSaved: boolean) => void;
};

export function ProductForm({ announce, onSaved, onCancel }: Props) {
  const [typed, setTyped] = useState<ProductTexts>({ sku: '', name: '', description: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState('');
  // The error of the field that already has the focus. An object, to announce the same text again.
  const [focusedError, setFocusedError] = useState<{ text: string }>();
  const [isSaving, setIsSaving] = useState(false);
  // The state changes too late to stop a double click.
  const isBusy = useRef(false);
  const unknownSkus = useRef(new Set<string>());
  const status = isSaving ? savingText : generalError;

  useEffect(() => (status ? announce(status) : undefined), [announce, status]);

  useEffect(
    () => (focusedError ? announce(focusedError.text) : undefined),
    [announce, focusedError],
  );

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (isBusy.current) {
      return;
    }
    setGeneralError('');
    setFocusedError(undefined);
    const { values, errors: newErrors } = checkProduct(typed);
    if (Object.keys(newErrors).length > 0) {
      showFieldErrors(newErrors);
      return;
    }

    isBusy.current = true;
    setErrors({});
    setIsSaving(true);
    const result = await createProduct(values);
    if (result.kind === 'saved') {
      // Still busy: a click can arrive before the form is removed.
      onSaved(result.product);
      return;
    }
    isBusy.current = false;
    setIsSaving(false);
    showFailure(result, values.sku.toLowerCase());
  }

  function showFailure(result: Exclude<SaveResult, { kind: 'saved' }>, sku: string) {
    if (result.kind === 'unknown') {
      unknownSkus.current.add(sku);
      setGeneralError(unknownText);
    } else if (Object.keys(result.errors).length === 0) {
      setGeneralError(rejectedText);
    } else if (result.isConflict && result.errors.sku && unknownSkus.current.has(sku)) {
      showFieldErrors({ ...result.errors, sku: `${result.errors.sku} ${earlierAttemptText}` });
    } else {
      showFieldErrors(result.errors);
    }
  }

  function showFieldErrors(newErrors: FieldErrors) {
    const first = fieldNames.find((field) => newErrors[field])!;
    const input = document.getElementById(`product-${first}`)!;
    // Moving the focus reads the error with the field. If it doesn't move, the status says it.
    const hasFocus = document.activeElement === input;
    // The errors must be on the page before the focus moves.
    flushSync(() => {
      setErrors(newErrors);
      setFocusedError(hasFocus ? { text: newErrors[first]! } : undefined);
    });
    input.focus();
  }

  function cancel() {
    if (!isBusy.current) {
      onCancel(unknownSkus.current.size > 0);
    }
  }

  function fieldProps(field: keyof ProductTexts) {
    return {
      id: `product-${field}`,
      value: typed[field],
      readOnly: isSaving,
      'aria-invalid': errors[field] !== undefined,
      'aria-describedby': errors[field] && `product-${field}-error`,
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setTyped((current) => ({ ...current, [field]: value }));
        setFocusedError(undefined);
        setErrors((current) => ({ ...current, [field]: undefined }));
      },
    };
  }

  function fieldError(field: keyof ProductTexts) {
    return (
      errors[field] && (
        <p id={`product-${field}-error`} className="error">
          {errors[field]}
        </p>
      )
    );
  }

  return (
    <form className="form" aria-label="Add product" autoComplete="off" noValidate onSubmit={save}>
      <div className="field">
        <label htmlFor="product-sku">SKU (required)</label>
        <input autoFocus {...fieldProps('sku')} />
        {fieldError('sku')}
      </div>
      <div className="field">
        <label htmlFor="product-name">Name (required)</label>
        <input {...fieldProps('name')} />
        {fieldError('name')}
      </div>
      <div className="field">
        <label htmlFor="product-description">Description (optional)</label>
        <textarea rows={3} {...fieldProps('description')} />
        {fieldError('description')}
      </div>
      {generalError && <p className="error">{generalError}</p>}
      {/* With `disabled`, Chromium loses the keyboard position while saving. */}
      <div className="buttons">
        <button type="submit" aria-disabled={isSaving}>
          {isSaving ? savingText : 'Save'}
        </button>
        <button type="button" aria-disabled={isSaving} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
