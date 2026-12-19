import { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { cx } from '../core/utils';
import { useField } from './Field';

export interface PhotoPickerProps {
  /** Addresses of the chosen photos. */
  value: string[];
  onChange: (next: string[]) => void;
  max?: number;
  className?: string;
}

/** Add, see and remove a few photos. They stay on this device: nothing is sent. */
export function PhotoPicker({ value, onChange, max = 4, className }: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const field = useField();
  const take = (files: File[]) => {
    const good = files.filter((f) => /^image\//.test(f.type)).slice(0, max - value.length);
    setError(good.length < files.length ? (files.some((f) => !/^image\//.test(f.type)) ? 'Choose a photo, like a JPG or PNG.' : `You can add up to ${max} photos.`) : '');
    if (good.length) onChange([...value, ...good.map((f) => URL.createObjectURL(f))]);
  };
  return (
    <div className={cx('mn-photo-picker', field?.invalid && 'is-invalid', className)}>
      <div className="mn-photos">
        {value.map((src, i) => <span key={src + i} className="mn-photo-tile"><img src={src} alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => { setError(''); onChange(value.filter((_, j) => j !== i)); }}><X aria-hidden /></button></span>)}
        {value.length < max && <button type="button" id={field?.id} className="mn-photo-add" aria-describedby={field?.describedBy} aria-label="Add photos" onClick={() => input.current?.click()}><ImagePlus aria-hidden /></button>}
      </div>
      {error && <span className="mn-photo-error" role="alert">{error}</span>}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}
