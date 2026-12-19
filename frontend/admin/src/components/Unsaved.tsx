import { useEffect, useRef, useState } from 'react';
import { PencilOff } from 'lucide-react';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from './Dialogs';

/** True when a form holds something different from what was saved. */
export const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

const question = { icon: PencilOff, title: 'Leave without saving?', text: 'Your changes will be lost.', confirm: 'Discard changes', cancel: 'Keep editing' };

/**
 * For forms that fill a page. Asks before the person leaves with unsaved edits.
 * Call `leave` just before moving on after a save. `inside` matches the paths where edits are kept.
 */
export function useUnsavedPage(dirty: boolean, inside?: RegExp) {
  const free = useRef(false);
  const blocker = useBlocker(({ currentLocation: from, nextLocation: to }) => dirty && !free.current && from.pathname !== to.pathname && !(inside?.test(to.pathname)));
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return {
    leave: () => { free.current = true; },
    dialog: <ConfirmDialog {...question} open={blocker.state === 'blocked'} onConfirm={() => { free.current = true; blocker.proceed?.(); }} onClose={() => { if (!free.current) blocker.reset?.(); }} />,
  };
}

/** For forms in a pop-up or side panel. Use `close` for Cancel, the cross, Escape and the backdrop. */
export function useUnsavedPanel(dirty: boolean, onClose: () => void) {
  const [ask, setAsk] = useState(false);
  return {
    close: () => (dirty ? setAsk(true) : onClose()),
    dialog: <ConfirmDialog {...question} title="Close without saving?" open={ask} onConfirm={onClose} onClose={() => setAsk(false)} />,
  };
}
