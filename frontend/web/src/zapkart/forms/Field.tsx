import {
  createContext, useContext, useEffect, useId, useMemo, useState,
  type HTMLAttributes, type LabelHTMLAttributes, type ReactNode,
} from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { cx } from '../core/utils';

/** What a <Field> hands to the control inside it. */
export interface FieldContextValue {
  /** id for the control (wired to the label's htmlFor). */
  id: string;
  /** id of the label element (for group controls that use aria-labelledby). */
  labelId: string;
  /** ids of the hint/error lines, for aria-describedby. */
  describedBy?: string;
  invalid: boolean;
  required: boolean;
  disabled: boolean;
  /** Controls such as Textarea and Slider report a live counter shown in the label. */
  setCounter: (text: ReactNode) => void;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** Read the surrounding <Field>, if any. */
export function useField(): FieldContextValue | null {
  return useContext(FieldContext);
}

/**
 * Report a counter to the surrounding Field's label (e.g. "58/300", "24h").
 * Returns true when a Field is present to show it.
 */
export function useFieldCounter(text: ReactNode | undefined): boolean {
  const field = useField();
  const set = field?.setCounter;
  useEffect(() => {
    if (!set || text === undefined) return;
    set(text);
  }, [set, text]);
  useEffect(() => {
    if (!set) return;
    return () => set(undefined);
  }, [set]);
  return Boolean(field);
}

/** Merge Field wiring into a native control's props. Explicit props always win. */
export function useFieldControl<P extends {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
  required?: boolean;
  disabled?: boolean;
}>(props: P, invalid?: boolean) {
  const field = useField();
  const isInvalid = Boolean(invalid ?? field?.invalid);
  return {
    id: props.id ?? field?.id,
    'aria-describedby': cx(field?.describedBy, props['aria-describedby']) || undefined,
    'aria-invalid': props['aria-invalid'] ?? (isInvalid || undefined),
    required: props.required ?? (field?.required || undefined),
    disabled: props.disabled ?? (field?.disabled || undefined),
    invalid: isInvalid,
  };
}

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  /** Adds the red required marker. */
  required?: boolean;
  /** Right-aligned counter, e.g. "58/300". */
  counter?: ReactNode;
  /** Render as <span> (for group controls that are not labelable). */
  as?: 'label' | 'span';
}

/** Sentence-case field label. Sits above the control. */
export function Label({ required, counter, as = 'label', className, children, htmlFor, ...rest }: LabelProps) {
  const inner = (
    <>
      <span>
        {children}
        {required && <span className="mn-req" aria-hidden>*</span>}
      </span>
      {counter !== undefined && counter !== null && <span className="mn-counter">{counter}</span>}
    </>
  );
  if (as === 'span') {
    return <span className={cx('mn-label', className)} {...(rest as HTMLAttributes<HTMLSpanElement>)}>{inner}</span>;
  }
  return <label className={cx('mn-label', className)} htmlFor={htmlFor} {...rest}>{inner}</label>;
}

export interface HintProps extends HTMLAttributes<HTMLSpanElement> {
  /** neutral (default) · error (replaces the hint, says how to fix) · success. */
  tone?: 'neutral' | 'error' | 'success';
}

/** Helper text under a control. Errors say how to fix the problem. */
export function Hint({ tone = 'neutral', className, children, ...rest }: HintProps) {
  const Icon = tone === 'error' ? CircleAlert : tone === 'success' ? CircleCheck : null;
  return (
    <span className={cx('mn-hint', tone !== 'neutral' && `mn-hint--${tone}`, className)} {...rest}>
      {Icon && <Icon aria-hidden />}
      {children}
    </span>
  );
}

export interface FieldProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Label text (sentence case). */
  label?: ReactNode;
  /** Helper text under the control. Hidden while `error` is set. */
  hint?: ReactNode;
  /** Error message; marks the control invalid and replaces the hint. */
  error?: ReactNode;
  /** Success message (e.g. "Verified with the NPI registry."). */
  success?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  /** Right-aligned counter in the label. Textarea and Slider fill this in on their own. */
  counter?: ReactNode;
  /** id for the control; generated when omitted. */
  htmlFor?: string;
  /**
   * The control is a group (radio group, segmented, time slots, swatches, OTP…):
   * the label renders as <span> and the group is named through aria-labelledby.
   */
  group?: boolean;
  /** Span both columns inside <FormGrid>. */
  full?: boolean;
  children: ReactNode;
}

/**
 * Label + control + hint/error, wired together: the control inside gets the id,
 * aria-describedby, aria-invalid and required state from context.
 */
export function Field({
  label, hint, error, success, required = false, disabled = false, counter, htmlFor, group, full, className, children, ...rest
}: FieldProps) {
  const auto = useId();
  const id = htmlFor ?? `${auto}-control`;
  const labelId = `${auto}-label`;
  const hintId = `${auto}-hint`;
  const [autoCounter, setCounter] = useState<ReactNode>(undefined);
  const invalid = Boolean(error);
  const message = error ?? success ?? hint;
  const tone: HintProps['tone'] = error ? 'error' : success ? 'success' : 'neutral';

  const ctx = useMemo<FieldContextValue>(
    () => ({ id, labelId, describedBy: message ? hintId : undefined, invalid, required, disabled, setCounter }),
    [id, labelId, hintId, message, invalid, required, disabled],
  );

  return (
    <div className={cx('mn-field', full && 'is-full', className)} {...rest}>
      {label !== undefined && (
        <Label
          as={group ? 'span' : 'label'}
          id={labelId}
          htmlFor={group ? undefined : id}
          required={required}
          counter={counter ?? autoCounter}
        >
          {label}
        </Label>
      )}
      <FieldContext.Provider value={ctx}>{children}</FieldContext.Provider>
      {message && (
        <Hint id={hintId} tone={tone} role={error ? 'alert' : undefined}>
          {message}
        </Hint>
      )}
    </div>
  );
}

/** For group controls: name the group by the Field label unless an aria-label is given. */
export function useGroupLabel(ariaLabel?: string, ariaLabelledBy?: string) {
  const field = useField();
  if (ariaLabel || ariaLabelledBy) return { 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy };
  return { 'aria-labelledby': field?.labelId };
}
