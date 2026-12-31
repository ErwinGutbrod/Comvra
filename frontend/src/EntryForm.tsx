import { useRef, type ComponentProps, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  createEntry,
  entryFields,
  updateEntry,
  type Entry,
  type EntrySaveResult,
  type Measure,
  type Product,
} from './api.ts';
import { checkEntry, quantityWithSerialText } from './entryRules.ts';
import { formatAmountToEdit, formatDate, formatQuantityToEdit } from './format.ts';
import type { Announce } from './PagedList.tsx';
import { useForm } from './useForm.tsx';

type Field = (typeof entryFields)[number];

const commonLabels = {
  expiryDate: 'Vencimiento (opcional)',
  serialNumber: 'Número de serie (opcional)',
  location: 'Ubicación (opcional)',
};
const labels: Record<Measure, Record<Field, string>> = {
  unit: {
    quantity: 'Cantidad (obligatoria)',
    cost: 'Costo por unidad (obligatorio)',
    ...commonLabels,
  },
  weight: {
    quantity: 'Cantidad en kilos (obligatoria)',
    cost: 'Costo por kilo (obligatorio)',
    ...commonLabels,
  },
};

// Not `type="number"`, which hides what was typed when it is wrong.
const inputProps: Partial<Record<Field, ComponentProps<'input'>>> = {
  quantity: { autoFocus: true },
  cost: { inputMode: 'decimal' },
  // Not `type="date"`, which the browser shows in its own language, also as month/day/year.
  expiryDate: { inputMode: 'numeric' },
};

const dateHint = 'Día, mes y año. Por ejemplo: 31/12/2026';
const hints: Record<Measure, Partial<Record<Field, string>>> = {
  unit: { expiryDate: dateHint },
  weight: { quantity: 'Por ejemplo: 0,350 son 350 gramos.', expiryDate: dateHint },
};

const goneTexts = {
  productNotFound: 'Este producto ya no existe, así que no se puede guardar el lote.',
  entryNotFound: 'Este lote ya no existe, así que no se pueden guardar los cambios.',
};
const canAddTwiceText =
  'No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto.';
const canAddAgainText =
  'No sabemos si el lote se agregó. Podés guardar de nuevo: con el mismo número de serie, no se va a agregar dos veces.';
const unknownChangeText = 'No sabemos si los cambios se guardaron. Podés guardarlos de nuevo.';
const earlierAttemptText = 'Puede que se haya guardado en tu intento anterior.';

type Props = {
  product: Product;
  // The entry to change. Without it, the form adds one.
  entry?: Entry;
  announce: Announce;
  onSaved: (entry: Entry) => void;
  // The entry may have been added, and saving again can add it twice.
  onMayBeAdded?: () => void;
  // `isListOld` is true after a save that shows that the lists can be out of date.
  onCancel: (isListOld: boolean) => void;
};

export function EntryForm({ product, entry, announce, onSaved, onMayBeAdded, onCancel }: Props) {
  // The product in the list can be out of date.
  const measure = entry?.measure ?? product.measure;
  const form = useForm(
    'entry',
    entryFields,
    {
      quantity: entry ? formatQuantityToEdit(entry.quantity, measure) : '',
      cost: entry ? formatAmountToEdit(entry.cost) : '',
      expiryDate: entry?.expiryDate ? formatDate(entry.expiryDate) : '',
      serialNumber: entry?.serialNumber ?? '',
      location: entry?.location ?? '',
    },
    announce,
  );
  const { generalError, setGeneralError, showFieldErrors, clearError, fieldProps } = form;
  const errorText = useRef<HTMLParagraphElement>(null);
  const unknownSerialNumbers = useRef(new Set<string>());

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const { values, errors } = checkEntry(form.typed, measure);
    if (!form.start(errors)) {
      return;
    }
    const result = await (entry
      ? updateEntry(product.id, entry.id, values)
      : createEntry(product.id, values));
    if (result.kind === 'saved') {
      onSaved(result.entry);
      return;
    }
    const isInvalid =
      result.kind === 'rejected' && !result.isConflict && Object.keys(result.errors).length > 0;
    form.stop(!isInvalid);
    showFailure(result, values.serialNumber?.toLowerCase());
  }

  function showFailure(
    result: Exclude<EntrySaveResult, { kind: 'saved' }>,
    serialNumber: string | undefined,
  ) {
    if (result.kind === 'unknown') {
      showUnknown(serialNumber);
    } else if (result.kind !== 'rejected') {
      setGeneralError(goneTexts[result.kind]);
    } else if (Object.keys(result.errors).length === 0) {
      setGeneralError(
        entry
          ? 'Los cambios no se guardaron. Revisá los datos y probá de nuevo.'
          : 'El lote no se guardó. Revisá los datos y probá de nuevo.',
      );
    } else if (result.errors.measure) {
      // The form has no field for it.
      setGeneralError(result.errors.measure);
    } else if (
      result.isConflict &&
      result.errors.serialNumber &&
      serialNumber &&
      unknownSerialNumbers.current.has(serialNumber)
    ) {
      showFieldErrors({
        ...result.errors,
        serialNumber: `${result.errors.serialNumber} ${earlierAttemptText}`,
      });
    } else {
      showFieldErrors(result.errors);
    }
  }

  function showUnknown(serialNumber: string | undefined) {
    if (entry) {
      setGeneralError(unknownChangeText);
    } else if (serialNumber) {
      unknownSerialNumbers.current.add(serialNumber);
      setGeneralError(canAddAgainText);
    } else {
      // The warning must be on the page before the focus moves.
      flushSync(() => setGeneralError(canAddTwiceText));
      // Away from the fields and "Guardar", so that pressing Enter again doesn't add it twice.
      errorText.current!.focus();
      onMayBeAdded?.();
    }
  }

  return (
    <form
      className="form"
      aria-label={entry ? `Editar lote de “${product.name}”` : `Agregar lote a “${product.name}”`}
      autoComplete="off"
      noValidate
      onSubmit={save}
    >
      {entryFields.map((field) => {
        const hint = hints[measure][field];
        const hintId = hint && `entry-${field}-hint`;
        const { onChange, ...props } = fieldProps(field, hintId);
        return (
          <div key={field} className="field">
            <label htmlFor={props.id}>{labels[measure][field]}</label>
            {hint && (
              <p id={hintId} className="hint">
                {hint}
              </p>
            )}
            <input
              {...inputProps[field]}
              {...(field === 'quantity' && {
                inputMode: measure === 'weight' ? 'decimal' : 'numeric',
              })}
              {...props}
              onChange={(event) => {
                onChange(event);
                if (field === 'serialNumber') {
                  clearError('quantity', quantityWithSerialText);
                }
              }}
            />
            {form.fieldError(field)}
          </div>
        );
      })}
      {generalError && (
        <p ref={errorText} tabIndex={-1} className="error">
          {generalError}
        </p>
      )}
      {form.buttons(onCancel)}
    </form>
  );
}
