import {
  createContext, forwardRef, useContext, useEffect, useId, useImperativeHandle, useRef,
  type ChangeEvent, type HTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from 'react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';
import { IconBox } from '../primitives/IconBox';
import { useField, useFieldControl, useGroupLabel } from './Field';

type NativeCheckProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'>;

/* ---------------------------------------------------------------- Checkbox */

export interface CheckboxProps extends NativeCheckProps {
  /** Text next to the box. Leave out for a bare box (give it an aria-label). */
  label?: ReactNode;
  /** Second line under the label. */
  description?: ReactNode;
  /** Mixed state, e.g. a "select all" with some rows selected. */
  indeterminate?: boolean;
}

/** Checkbox for choices that are submitted with a form. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, indeterminate, className, ...rest },
  ref,
) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLInputElement);
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = Boolean(indeterminate);
  }, [indeterminate]);
  const box = (
    <input
      ref={inner}
      type="checkbox"
      className={cx('mn-checkbox', label === undefined && className)}
      {...rest}
    />
  );
  if (label === undefined) return box;
  return (
    <label className={cx('mn-check', className)}>
      {box}
      <span>
        {label}
        {description && <small>{description}</small>}
      </span>
    </label>
  );
});

/* ------------------------------------------------------------ Radio group */

interface RadioCtx {
  name: string;
  value: string | undefined;
  setValue: (v: string) => void;
  disabled?: boolean;
}

const RadioContext = createContext<RadioCtx | null>(null);

/** Shared radio wiring for Radio and ChoiceCard. */
function useRadio(value: string | undefined, props: NativeCheckProps) {
  const group = useContext(RadioContext);
  if (!group || value === undefined) return props;
  return {
    ...props,
    name: props.name ?? group.name,
    value,
    checked: group.value === value,
    disabled: props.disabled ?? group.disabled,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      props.onChange?.(e);
      if (e.target.checked) group.setValue(value);
    },
  };
}

export interface RadioProps extends Omit<NativeCheckProps, 'value'> {
  /** Value inside a RadioGroup. */
  value?: string;
  label?: ReactNode;
  description?: ReactNode;
}

/** One radio. Use inside <RadioGroup> so name and checked state are handled for you. */
export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { label, description, value, className, ...rest },
  ref,
) {
  const wired = useRadio(value, rest);
  const dot = <input ref={ref} type="radio" className={cx('mn-radio', label === undefined && className)} value={value} {...wired} />;
  if (label === undefined) return dot;
  return (
    <label className={cx('mn-check', className)}>
      {dot}
      <span>
        {label}
        {description && <small>{description}</small>}
      </span>
    </label>
  );
});

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Shorthand for rendering <Radio> rows. Or pass Radio / ChoiceCard children. */
  options?: RadioOption[];
  name?: string;
  disabled?: boolean;
  /** vertical (default) or horizontal. */
  direction?: 'vertical' | 'horizontal';
}

/** One choice from a short list. Use with <Field group label="…">. */
export function RadioGroup({
  value, defaultValue, onChange, options, name, disabled, direction = 'vertical', className, children, ...rest
}: RadioGroupProps) {
  const auto = useId();
  const [current, setCurrent] = useControllable<string | undefined>(value, defaultValue, onChange as ((v: string | undefined) => void) | undefined);
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  const field = useField();
  return (
    <RadioContext.Provider value={{ name: name ?? auto, value: current, setValue: setCurrent, disabled: disabled ?? field?.disabled }}>
      <div
        role="radiogroup"
        className={cx(direction === 'vertical' ? 'u-col' : 'u-row u-wrap', className)}
        aria-describedby={field?.describedBy}
        {...rest}
        {...labelled}
      >
        {options?.map((o) => (
          <Radio key={o.value} value={o.value} label={o.label} description={o.description} disabled={o.disabled} />
        ))}
        {children}
      </div>
    </RadioContext.Provider>
  );
}

/* ----------------------------------------------------------------- Switch */

export interface SwitchProps extends NativeCheckProps {
  /** Text before the switch; the row spreads label and switch apart. */
  label?: ReactNode;
  /** Second line under the label. */
  description?: ReactNode;
  /** md 30×18 (default) · lg 38×22. */
  size?: 'md' | 'lg';
}

/** On/off for settings that apply immediately. Use a Checkbox when the form must be submitted. */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, description, size = 'md', className, style, ...rest },
  ref,
) {
  const { invalid, ...wired } = useFieldControl(rest);
  const input = (
    <input
      ref={ref}
      type="checkbox"
      role="switch"
      className={cx('mn-switch', size === 'lg' && 'mn-switch--lg', invalid && 'is-invalid', label === undefined && className)}
      {...rest}
      {...(label === undefined ? wired : {})}
      style={label === undefined ? style : undefined}
    />
  );
  if (label === undefined) return input;
  return (
    <label className={cx('u-row u-between mn-switch-row', rest.disabled && 'is-disabled', className)} style={style}>
      <span className="u-col u-gap-0">
        <span>{label}</span>
        {description && <span className="u-faint u-xs">{description}</span>}
      </span>
      {input}
    </label>
  );
});

/* ------------------------------------------------------------ Choice card */

export interface ChoiceCardProps extends Omit<NativeCheckProps, 'value' | 'title'> {
  /** radio (default, use inside RadioGroup) or checkbox. */
  type?: 'radio' | 'checkbox';
  value?: string;
  title: ReactNode;
  description?: ReactNode;
  /** Icon tile that names the option. */
  icon?: IconType;
}

/** A large, bordered choice with a title and a short description. */
export const ChoiceCard = forwardRef<HTMLInputElement, ChoiceCardProps>(function ChoiceCard(
  { type = 'radio', value, title, description, icon, className, ...rest },
  ref,
) {
  const radio = useRadio(type === 'radio' ? value : undefined, rest);
  const props = type === 'radio' ? radio : rest;
  return (
    <label className={cx('mn-choice-card', className)}>
      <input ref={ref} type={type} className={type === 'radio' ? 'mn-radio' : 'mn-checkbox'} value={value} {...props} />
      {icon && <IconBox icon={icon} />}
      <div>
        <strong>{title}</strong>
        {description && <span>{description}</span>}
      </div>
    </label>
  );
});
