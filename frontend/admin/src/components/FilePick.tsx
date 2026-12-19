import { useRef } from 'react';
import { FileCheck, Upload, X } from 'lucide-react';
import { cx, useField } from '@/zapkart';

/** One document next to its number. Same height as a text field. Shows only the file name: this is a prototype, nothing is sent. */
export function FilePick({ value, onChange }: { value?: string; onChange: (name?: string) => void }) {
  const field = useField();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cx('adm-file', value && 'is-done', field?.invalid && 'is-invalid')}>
      <button type="button" id={field?.id} aria-describedby={field?.describedBy} aria-invalid={field?.invalid || undefined} onClick={() => input.current?.click()}>
        {value ? <FileCheck aria-hidden /> : <Upload aria-hidden />}
        <span>{value ?? 'Choose PDF or photo'}</span>
      </button>
      {value && <button type="button" className="adm-file-x" aria-label={`Remove ${value}`} onClick={() => onChange(undefined)}><X aria-hidden /></button>}
      <input ref={input} type="file" accept=".pdf,image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(f.name); e.target.value = ''; }} />
    </div>
  );
}
