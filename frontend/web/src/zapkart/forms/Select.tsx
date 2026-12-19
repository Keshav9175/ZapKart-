import type { IconType } from '../core/types';
import { Combobox } from './Combobox';
import type { InputSize } from './Input';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  options: Array<string | SelectOption>;
  value?: string;
  /** First option when left out, unless there is a placeholder. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  icon?: IconType;
  /** sm 28 · md 32 (default) · lg 40. */
  size?: InputSize;
  /** Search box on top of the list. On by itself for more than 9 options. */
  searchable?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

/** Choose one thing from a list. Our own list, never the browser's. Type a letter to jump to an option. */
export function Select({ options, defaultValue, placeholder, searchable, ...rest }: SelectProps) {
  const list = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return <Combobox {...rest} options={list} placeholder={placeholder} defaultValue={defaultValue ?? (placeholder ? undefined : list[0]?.value)} searchable={searchable ?? list.length > 9} />;
}
