import { useState, type ReactNode } from 'react';
import type { IconType } from '../core/types';
import { RadioGroup } from '../forms/Choice';
import { Field } from '../forms/Field';
import { Textarea } from '../forms/Textarea';
import { Button } from '../primitives/Button';
import { IconBox } from '../primitives/IconBox';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  icon: IconType;
  /** Ask the question: "Archive Tomatoes?" */
  title: string;
  /** What happens next. */
  text: ReactNode;
  /** Says what it does: "Archive product". */
  confirm: string;
  cancel?: string;
  danger?: boolean;
}

/** One clear question before something hard to undo. */
export function ConfirmDialog({ open, onClose, onConfirm, icon, title, text, confirm, cancel = 'Keep it', danger = true }: ConfirmDialogProps) {
  return (
    <Modal
      open={open} onClose={onClose} role="alertdialog" size="sm" title={title} description={text} icon={<IconBox size="lg" tone={danger ? 'danger' : 'primary'} icon={icon} />}
      footer={<><Button onClick={onClose}>{cancel}</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button></>}
    />
  );
}

export interface ReasonDialogProps extends Omit<ConfirmDialogProps, 'onConfirm'> {
  onConfirm: (reason: string) => void;
  reasons: string[];
  label: string;
}

const OTHER = 'Something else';

/** Same as ConfirmDialog, but the person has to say why. */
export function ReasonDialog({ open, onClose, onConfirm, icon, title, text, confirm, cancel = 'Go back', danger = true, reasons, label }: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [error, setError] = useState('');
  const close = () => { setReason(''); setOther(''); setError(''); onClose(); };
  const submit = () => {
    const final = reason === OTHER ? other.trim() : reason;
    if (!final) { setError(reason === OTHER ? 'Write a short reason.' : 'Choose a reason.'); return; }
    onConfirm(final);
    close();
  };
  return (
    <Modal
      open={open} onClose={close} size="sm" title={title} description={text} icon={<IconBox size="lg" tone={danger ? 'danger' : 'warning'} icon={icon} />}
      footer={<><Button onClick={close}>{cancel}</Button><Button variant={danger ? 'danger' : 'primary'} onClick={submit}>{confirm}</Button></>}
    >
      <Field label={label} group required error={reason === OTHER ? undefined : error}>
        <RadioGroup value={reason} onChange={(v) => { setReason(v); setError(''); }} options={[...reasons, OTHER].map((r) => ({ value: r, label: r }))} />
      </Field>
      {reason === OTHER && <Field label="Reason" required error={error}><Textarea rows={2} maxLength={80} value={other} onChange={(e) => { setOther(e.target.value); setError(''); }} /></Field>}
    </Modal>
  );
}
