import { useState, type ReactNode } from 'react';
import { PenLine } from 'lucide-react';
import { ConfirmDialog } from './Confirm';

/**
 * Asks before closing something with typed work in it.
 * Use `tryClose` as the dialog's onClose, and render `confirm` after the dialog so it opens on top.
 */
export function useDiscard(dirty: boolean, onClose: () => void): { tryClose: () => void; confirm: ReactNode } {
  const [asking, setAsking] = useState(false);
  return {
    tryClose: () => (dirty ? setAsking(true) : onClose()),
    confirm: <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={onClose} icon={PenLine} title="Leave without saving?" text="What you typed will be lost." confirm="Leave" cancel="Keep editing" />,
  };
}
