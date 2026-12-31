import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Announce } from './PagedList.tsx';

const savingText = 'Guardando…';

type FormErrors<Field extends string> = Partial<Record<Field, string>>;

// What was typed, its errors, and one save at a time. The id of each input, or of a group of
// options, is `prefix-field`.
export function useForm<Field extends string>(
  prefix: string,
  // In the order of the page: after a save with errors, the focus goes to the first wrong one.
  fields: readonly Field[],
  initial: Record<Field, string>,
  announce: Announce,
) {
  const [typed, setTyped] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<Field>>({});
  const [generalError, setGeneralError] = useState('');
  // The error of the field that already has the focus. An object, to announce the same text again.
  const [focusedError, setFocusedError] = useState<{ text: string }>();
  const [isSaving, setIsSaving] = useState(false);
  // The state changes too late to stop a double click.
  const isBusy = useRef(false);
  const isListOld = useRef(false);
  const status = isSaving ? savingText : generalError;

  useEffect(() => (status ? announce(status) : undefined), [announce, status]);

  useEffect(
    () => (focusedError ? announce(focusedError.text) : undefined),
    [announce, focusedError],
  );

  // Returns false if nothing must be sent: it is already saving, or there are errors, now shown.
  function start(newErrors: FormErrors<Field>) {
    if (isBusy.current) {
      return false;
    }
    setFocusedError(undefined);
    if (Object.keys(newErrors).length > 0) {
      showFieldErrors(newErrors);
      return false;
    }
    // Only now: a warning about the earlier attempt is still true if nothing is sent.
    setGeneralError('');
    isBusy.current = true;
    setErrors({});
    setIsSaving(true);
    return true;
  }

  // Not after a success: a click can arrive before the form is removed.
  // `isNowOld` is true if the save shows that the list can be out of date.
  function stop(isNowOld: boolean) {
    isListOld.current ||= isNowOld;
    isBusy.current = false;
    setIsSaving(false);
  }

  function showFieldErrors(newErrors: FormErrors<Field>) {
    const first = fields.find((field) => newErrors[field])!;
    const element = document.getElementById(`${prefix}-${first}`)!;
    // In a group, the chosen option.
    const input = element.querySelector<HTMLElement>('input:checked') ?? element;
    // Moving the focus reads the error with the field. If it doesn't move, the status says it.
    const hasFocus = document.activeElement === input;
    // The errors must be on the page before the focus moves.
    flushSync(() => {
      setErrors(newErrors);
      setFocusedError(hasFocus ? { text: newErrors[first]! } : undefined);
    });
    input.focus();
  }

  // Removes the error of a field, only if it is this one.
  function clearError(field: Field, text: string) {
    setErrors((current) =>
      current[field] === text ? { ...current, [field]: undefined } : current,
    );
  }

  // Changes these fields and removes their errors. Returns false if it is saving: nothing changes.
  function setFields(values: Partial<Record<Field, string>>) {
    if (isBusy.current) {
      return false;
    }
    setTyped((current) => ({ ...current, ...values }));
    setFocusedError(undefined);
    const noErrors = Object.fromEntries(Object.keys(values).map((field) => [field, undefined]));
    setErrors((current) => ({ ...current, ...noErrors }));
    return true;
  }

  // The error is read before the hint.
  function describedBy(field: Field, hintId?: string) {
    const errorId = errors[field] && `${prefix}-${field}-error`;
    return [errorId, hintId].filter(Boolean).join(' ') || undefined;
  }

  // `hintId` is the id of a text that explains the field, or several with spaces between them.
  function fieldProps(field: Field, hintId?: string) {
    return {
      id: `${prefix}-${field}`,
      value: typed[field],
      readOnly: isSaving,
      'aria-invalid': errors[field] !== undefined,
      'aria-describedby': describedBy(field, hintId),
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setTyped((current) => ({ ...current, [field]: value }));
        setFocusedError(undefined);
        setErrors((current) => ({ ...current, [field]: undefined }));
      },
    };
  }

  // For a field with visible options instead of an input.
  function groupProps(field: Field) {
    return { id: `${prefix}-${field}`, 'aria-invalid': errors[field] !== undefined };
  }

  // The descriptions are on each option, so that they are read when one gets the focus.
  function optionProps(field: Field, option: string, hintId?: string) {
    return {
      type: 'radio',
      name: `${prefix}-${field}`,
      value: option,
      checked: typed[field] === option,
      'aria-disabled': isSaving,
      'aria-describedby': describedBy(field, hintId),
    };
  }

  function fieldError(field: Field) {
    return (
      errors[field] && (
        <p id={`${prefix}-${field}-error`} className="error">
          {errors[field]}
        </p>
      )
    );
  }

  function buttons(onCancel: (isListOld: boolean) => void) {
    // With `disabled`, Chromium loses the keyboard position while saving.
    return (
      <div className="buttons">
        <button type="submit" aria-disabled={isSaving}>
          {isSaving ? savingText : 'Guardar'}
        </button>
        <button
          type="button"
          aria-disabled={isSaving}
          onClick={() => {
            if (!isBusy.current) {
              onCancel(isListOld.current);
            }
          }}
        >
          Cancelar
        </button>
      </div>
    );
  }

  return {
    typed,
    generalError,
    setGeneralError,
    showFieldErrors,
    clearError,
    setFields,
    start,
    stop,
    fieldProps,
    groupProps,
    optionProps,
    fieldError,
    buttons,
  };
}
