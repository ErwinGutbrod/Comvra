import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  createProduct,
  productFields,
  updateProduct,
  type Measure,
  type Product,
  type SaveResult,
} from './api.ts';
import { formatAmountToEdit } from './format.ts';
import type { Announce } from './PagedList.tsx';
import { checkProduct, trimText } from './productRules.ts';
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

const options: { measure: Measure; text: string }[] = [
  { measure: 'unit', text: 'Por unidad' },
  { measure: 'weight', text: 'Por peso, en kilos' },
];
const priceTexts = {
  unit: {
    label: 'Precio de venta (opcional)',
    hint: 'Lo que le cobrás al cliente por cada unidad. Si todavía no lo sabés, dejá el campo vacío.',
    erased: 'Borramos el precio de este campo porque era por kilo. Escribí el precio por unidad.',
  },
  weight: {
    label: 'Precio de venta por kilo (opcional)',
    hint: 'Lo que le cobrás al cliente por cada kilo. Si todavía no lo sabés, dejá el campo vacío.',
    erased: 'Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo.',
  },
};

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
  // 0 is a real price.
  const savedPrice = product && product.price !== null ? formatAmountToEdit(product.price) : '';
  const form = useForm(
    'product',
    productFields,
    {
      sku: product?.sku ?? '',
      name: product?.name ?? '',
      description: product?.description ?? '',
      measure: product?.measure ?? 'unit',
      price: savedPrice,
    },
    announce,
  );
  const { generalError, setGeneralError, showFieldErrors, fieldProps, fieldError } = form;
  const unknownSkus = useRef(new Set<string>());
  // The price was erased because the measure changed.
  const [isPriceErased, setIsPriceErased] = useState(false);
  const measure = form.typed.measure as Measure;
  const priceText = priceTexts[measure];
  const erasedText = isPriceErased ? priceText.erased : '';

  useEffect(() => (erasedText ? announce(erasedText) : undefined), [announce, erasedText]);

  // A price per unit isn't a price per kilo, so a saved one is never kept with another measure.
  function changeMeasure(newMeasure: Measure) {
    if (!product) {
      form.setFields({ measure: newMeasure });
      return;
    }
    const isSaved = newMeasure === product.measure;
    if (form.setFields({ measure: newMeasure, price: isSaved ? savedPrice : '' })) {
      setIsPriceErased(!isSaved && trimText(form.typed.price) !== '');
    }
  }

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
    // The list can still say that the product has no entries.
    const hasEntries = result.kind === 'rejected' && result.errors.measure !== undefined;
    form.stop(result.kind !== 'rejected' || hasEntries);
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
      <fieldset role="radiogroup" className="field options" {...form.groupProps('measure')}>
        <legend>¿Cómo se vende?</legend>
        {product && (
          <p id="product-measure-hint" className="hint">
            Solo se puede cambiar si el producto no tiene lotes.
          </p>
        )}
        {options.map((option) => (
          <label key={option.measure}>
            <input
              {...form.optionProps('measure', option.measure, product && 'product-measure-hint')}
              onChange={() => changeMeasure(option.measure)}
            />
            {option.text}
          </label>
        ))}
        {fieldError('measure')}
      </fieldset>
      <div className="field">
        <label htmlFor="product-price">{priceText.label}</label>
        <p id="product-price-hint" className="hint">
          {priceText.hint}
        </p>
        {/* Not `type="number"`, which hides what was typed when it is wrong. */}
        <input
          inputMode="decimal"
          {...fieldProps(
            'price',
            erasedText ? 'product-price-hint product-price-erased' : 'product-price-hint',
          )}
        />
        {fieldError('price')}
        {erasedText && <p id="product-price-erased">{erasedText}</p>}
      </div>
      {generalError && <p className="error">{generalError}</p>}
      {form.buttons(onCancel)}
    </form>
  );
}
