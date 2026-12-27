import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  createProduct,
  updateProduct,
  type FieldErrors,
  type Product,
  type SaveResult,
} from './api.ts';
import type { Announce } from './PagedList.tsx';
import { checkProduct, type ProductTexts } from './productRules.ts';

const fieldNames = ['sku', 'name', 'description'] as const;

const savingText = 'Saving…';
const goneText = "This product no longer exists, so the changes can't be saved.";
const addTexts = {
  unknown:
    "The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice.",
  rejected: 'The product was not saved. Check the values and try again.',
};
const editTexts = {
  unknown: 'The changes may or may not have been saved. You can save them again.',
  rejected: 'The changes were not saved. Check the values and try again.',
};
const earlierAttemptText = 'Your earlier attempt may have saved it.';

type Props = {
  // The product to change. Without it, the form adds one.
  product?: Product;
  announce: Announce;
  onSaved: (product: Product) => void;
  // `isListOld` is true after a save that shows that the list can be out of date.
  onCancel: (isListOld: boolean) => void;
};

export function ProductForm({ product, announce, onSaved, onCancel }: Props) {
  const texts = product ? editTexts : addTexts;
  const [typed, setTyped] = useState<ProductTexts>({
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    description: product?.description ?? '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState('');
  // The error of the field that already has the focus. An object, to announce the same text again.
  const [focusedError, setFocusedError] = useState<{ text: string }>();
  const [isSaving, setIsSaving] = useState(false);
  // The state changes too late to stop a double click.
  const isBusy = useRef(false);
  const isListOld = useRef(false);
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
    const result = await (product ? updateProduct(product.id, values) : createProduct(values));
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
      isListOld.current = true;
      unknownSkus.current.add(sku);
      setGeneralError(texts.unknown);
    } else if (result.kind === 'notFound') {
      isListOld.current = true;
      setGeneralError(goneText);
    } else if (Object.keys(result.errors).length === 0) {
      setGeneralError(texts.rejected);
    } else if (!product && result.isConflict && result.errors.sku && unknownSkus.current.has(sku)) {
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
      onCancel(isListOld.current);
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
    <form
      className="form"
      aria-label={product ? `Edit “${product.name}”` : 'Add product'}
      autoComplete="off"
      noValidate
      onSubmit={save}
    >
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
