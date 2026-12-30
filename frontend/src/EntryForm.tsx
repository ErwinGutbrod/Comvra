import { useRef, type ComponentProps, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  createEntry,
  entryFields,
  updateEntry,
  type Entry,
  type EntrySaveResult,
  type Product,
} from './api.ts';
import { checkEntry, quantityWithSerialText } from './entryRules.ts';
import { formatAmountToEdit, formatDate } from './format.ts';
import type { Announce } from './PagedList.tsx';
import { useForm } from './useForm.tsx';

const labels = {
  quantity: 'Quantity (required)',
  cost: 'Cost per unit (required)',
  price: 'Price per unit (required)',
  expiryDate: 'Expiry date (optional)',
  serialNumber: 'Serial number (optional)',
  location: 'Location (optional)',
};

// Not `type="number"`, which hides what was typed when it is wrong.
const inputProps: Partial<Record<keyof typeof labels, ComponentProps<'input'>>> = {
  quantity: { inputMode: 'numeric', autoFocus: true },
  cost: { inputMode: 'decimal' },
  price: { inputMode: 'decimal' },
  // Not `type="date"`, which the browser shows in its own language, also as month/day/year.
  expiryDate: { inputMode: 'numeric' },
};

const hints: Partial<Record<keyof typeof labels, string>> = {
  expiryDate: 'Día, mes y año. Por ejemplo: 31/12/2026',
};

const goneTexts = {
  productNotFound: "This product no longer exists, so the values can't be saved.",
  entryNotFound: "This entry no longer exists, so the values can't be saved.",
};
const canAddTwiceText =
  'The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first.';
const canAddAgainText =
  "The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice.";
const unknownChangeText = 'The changes may or may not have been saved. You can save them again.';
const earlierAttemptText = 'Your earlier attempt may have saved it.';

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
  const form = useForm(
    'entry',
    entryFields,
    {
      quantity: entry ? String(entry.quantity) : '',
      cost: entry ? formatAmountToEdit(entry.cost) : '',
      price: entry ? formatAmountToEdit(entry.price) : '',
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
    const { values, errors } = checkEntry(form.typed);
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
        `${entry ? 'The changes were' : 'The entry was'} not saved. Check the values and try again.`,
      );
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
      // Away from the fields and "Save", so that pressing Enter again doesn't add it twice.
      errorText.current!.focus();
      onMayBeAdded?.();
    }
  }

  return (
    <form
      className="form"
      aria-label={`${entry ? 'Edit entry of' : 'Add entry to'} “${product.name}”`}
      autoComplete="off"
      noValidate
      onSubmit={save}
    >
      {entryFields.map((field) => {
        const hint = hints[field];
        const hintId = hint && `entry-${field}-hint`;
        const { onChange, ...props } = fieldProps(field, hintId);
        return (
          <div key={field} className="field">
            <label htmlFor={props.id}>{labels[field]}</label>
            {hint && (
              <p id={hintId} className="hint">
                {hint}
              </p>
            )}
            <input
              {...inputProps[field]}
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
