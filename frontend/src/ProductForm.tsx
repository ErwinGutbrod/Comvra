import { useRef, type SubmitEvent } from 'react';
import {
  createProduct,
  productFields,
  updateProduct,
  type Product,
  type SaveResult,
} from './api.ts';
import { formatAmountToEdit } from './format.ts';
import type { Announce } from './PagedList.tsx';
import { checkProduct } from './productRules.ts';
import { useForm } from './useForm.tsx';

const goneText = 'Este producto ya no existe, así que no se pueden guardar los cambios.';
const addTexts = {
  unknown:
    'No sabemos si el producto se guardó. Podés guardar de nuevo: como el código no se puede repetir, no se va a agregar dos veces.',
  rejected: 'El producto no se guardó. Revisá los datos y probá de nuevo.',
};
const editTexts = {
  unknown: 'No sabemos si los cambios se guardaron. Podés guardarlos de nuevo.',
  rejected: 'Los cambios no se guardaron. Revisá los datos y probá de nuevo.',
};
const earlierAttemptText = 'Puede que se haya guardado en tu intento anterior.';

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
    productFields,
    {
      sku: product?.sku ?? '',
      name: product?.name ?? '',
      description: product?.description ?? '',
      // 0 is a real price.
      price: product && product.price !== null ? formatAmountToEdit(product.price) : '',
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
      aria-label={product ? `Editar “${product.name}”` : 'Agregar producto'}
      autoComplete="off"
      noValidate
      onSubmit={save}
    >
      <div className="field">
        <label htmlFor="product-sku">Código (obligatorio)</label>
        <input autoFocus {...fieldProps('sku')} />
        {fieldError('sku')}
      </div>
      <div className="field">
        <label htmlFor="product-name">Nombre (obligatorio)</label>
        <input {...fieldProps('name')} />
        {fieldError('name')}
      </div>
      <div className="field">
        <label htmlFor="product-description">Descripción (opcional)</label>
        <textarea rows={3} {...fieldProps('description')} />
        {fieldError('description')}
      </div>
      <div className="field">
        <label htmlFor="product-price">Precio de venta (opcional)</label>
        <p id="product-price-hint" className="hint">
          Lo que le cobrás al cliente por cada unidad. Si todavía no lo sabés, dejá el campo vacío.
        </p>
        {/* Not `type="number"`, which hides what was typed when it is wrong. */}
        <input inputMode="decimal" {...fieldProps('price', 'product-price-hint')} />
        {fieldError('price')}
      </div>
      {generalError && <p className="error">{generalError}</p>}
      {form.buttons(onCancel)}
    </form>
  );
}
