import { forwardRef, useState, type ChangeEvent, type TextareaHTMLAttributes } from 'react';
import { cx } from '../core/utils';
import { useFieldControl, useFieldCounter } from './Field';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  /**
   * Show "length/maxLength" in the surrounding Field's label.
   * Defaults to true when `maxLength` is set.
   */
  showCount?: boolean;
}

/** Multi-line text. With `maxLength` inside a <Field>, a live counter appears in the label. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, showCount, maxLength, className, onChange, ...rest },
  ref,
) {
  const { invalid: isInvalid, ...wired } = useFieldControl(rest, invalid);
  const [innerLength, setInnerLength] = useState(() => String(rest.defaultValue ?? '').length);
  const length = rest.value !== undefined ? String(rest.value).length : innerLength;
  const counting = showCount ?? maxLength !== undefined;
  useFieldCounter(counting ? `${length}/${maxLength ?? '∞'}` : undefined);

  const handle = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setInnerLength(e.target.value.length);
    onChange?.(e);
  };

  return (
    <textarea
      ref={ref}
      maxLength={maxLength}
      onChange={handle}
      {...rest}
      {...wired}
      className={cx('mn-textarea', isInvalid && 'is-invalid', className)}
    />
  );
});
