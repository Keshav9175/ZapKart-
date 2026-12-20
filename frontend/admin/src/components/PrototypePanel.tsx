import { useState } from 'react';
import { Eye, X } from 'lucide-react';
import { Button, RadioGroup } from '@/zapkart';
import { useSession, type ScreenState } from '@admin/state/Session';

const states: { value: ScreenState; label: string }[] = [
  { value: 'ready', label: 'Normal' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }, { value: 'error', label: 'Failed' }, { value: 'offline', label: 'Offline' }, { value: 'crash', label: 'Broken' },
];

/** Not part of the product. Lets a reviewer look at every screen state. Who you are comes from the real login now. */
export function PrototypePanel() {
  const [open, setOpen] = useState(false);
  const { screen, setScreen } = useSession();
  return (
    <>
    <Button variant="ghost" className="adm-proto-open" icon={Eye} aria-label="Preview" aria-expanded={open} onClick={() => setOpen(!open)}><span>Preview</span></Button>
    {open && (
    <aside className="adm-proto" aria-label="Prototype preview">
      <header><strong>Preview the prototype</strong><Button variant="ghost" size="sm" iconOnly icon={X} aria-label="Close preview" onClick={() => setOpen(false)} /></header>
      <p className="adm-proto-label" id="proto-state">Screen state</p>
      <RadioGroup aria-labelledby="proto-state" value={screen} onChange={(v) => setScreen(v as ScreenState)} options={states} direction="horizontal" />
    </aside>
    )}
    </>
  );
}

