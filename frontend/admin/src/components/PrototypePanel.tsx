import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Eye, X } from 'lucide-react';
import { Avatar, Button, RadioGroup, Select } from '@/zapkart';
import { demoAccounts } from '@admin/data/people';
import { useAdmin } from '@admin/state/AdminData';
import { useAuth, useSession, type ScreenState } from '@admin/state/Session';

const states: { value: ScreenState; label: string }[] = [
  { value: 'ready', label: 'Normal' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }, { value: 'error', label: 'Failed' }, { value: 'offline', label: 'Offline' }, { value: 'crash', label: 'Broken' },
];

/** Not part of the product. Lets a reviewer change the role and look at every screen state. */
export function PrototypePanel() {
  const [open, setOpen] = useState(false);
  const { staff, roles } = useAdmin();
  const { user, screen, setScreen } = useSession();
  const { logIn } = useAuth();
  const go = useNavigate();
  const people = staff.filter((s) => s.status === 'active' && (demoAccounts.includes(s.id) || s.id === user.id));
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name;
  return (
    <>
    <Button variant="ghost" className="adm-proto-open" icon={Eye} aria-label="Preview" aria-expanded={open} onClick={() => setOpen(!open)}><span>Preview</span></Button>
    {open && (
    <aside className="adm-proto" aria-label="Prototype preview">
      <header><strong>Preview the prototype</strong><Button variant="ghost" size="sm" iconOnly icon={X} aria-label="Close preview" onClick={() => setOpen(false)} /></header>
      <p className="adm-proto-label" id="proto-role">See the dashboard as</p>
      <div className="adm-proto-person"><Avatar name={user.name} size="md" /><Select aria-labelledby="proto-role" value={user.id} onChange={(id) => { logIn(id); go('/'); }} options={people.map((s) => ({ value: s.id, label: `${roleName(s.roleId)}: ${s.name}` }))} /></div>
      <p className="adm-proto-label" id="proto-state">Screen state</p>
      <RadioGroup aria-labelledby="proto-state" value={screen} onChange={(v) => setScreen(v as ScreenState)} options={states} direction="horizontal" />
    </aside>
    )}
    </>
  );
}

