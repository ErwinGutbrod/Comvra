import { useRef, type SubmitEvent } from 'react';
import { createProduct, updateProduct, type Product, type SaveResult } from './api.ts';
import type { Announce } from './PagedList.tsx';
import { checkProduct } from './productRules.ts';
import { useForm } from './useForm.tsx';

const fieldNames = ['sku', 'name', 'description'] as const;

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
  const form = useForm(
    'product',
    fieldNames,
    {
      sku: product?.sku ?? '',
      name: product?.name ?? '',
      description: product?.description ?? '',
    },
    announce,
  );
  const { generalError, setGeneralError, showFieldErrors, fieldProps, fieldError } = form;
  const unknownSkus = useRef(new Set<string>());

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const { values, errors } = checkProduct(form.typed);
    if (!form.start(errors)) {
      return;
    }
    const result = await (product ? updateProduct(product.id, values) : createProduct(values));
    if (result.kind === 'saved') {
      onSaved(result.product);
      return;
    }
    form.stop(result.kind !== 'rejected');
    showFailure(result, values.sku.toLowerCase());
  }

  function showFailure(result: Exclude<SaveResult, { kind: 'saved' }>, sku: string) {
    if (result.kind === 'unknown') {
      unknownSkus.current.add(sku);
      setGeneralError(texts.unknown);
    } else if (result.kind === 'notFound') {
      setGeneralError(goneText);
    } else if (Object.keys(result.errors).length === 0) {
      setGeneralError(texts.rejected);
    } else if (!product && result.isConflict && result.errors.sku && unknownSkus.current.has(sku)) {
      showFieldErrors({ ...result.errors, sku: `${result.errors.sku} ${earlierAttemptText}` });
    } else {
      showFieldErrors(result.errors);
    }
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
      {form.buttons(onCancel)}
    </form>
  );
}
