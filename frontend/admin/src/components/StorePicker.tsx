import { ChevronDown } from 'lucide-react';
import { Button, Dropdown, Menu, MenuItem, MenuLabel, MenuSeparator } from '@/zapkart';
import { storeStatusInfo } from '@admin/data/rules';
import { useSession } from '@admin/state/Session';

/** Which store the pages show. Sits in the top bar. People with one store just see its name. */
export function StorePicker() {
  const { myStores, storeId, setStoreId, role } = useSession();
  const all = role.scope === 'all' ? 'All stores' : 'All my stores';
  if (myStores.length === 1) return <span className="adm-place">{myStores[0].name}</span>;
  const name = myStores.find((s) => s.id === storeId)?.name ?? all;
  return (
    <Dropdown align="end" className="adm-picker" trigger={<Button variant="ghost" iconEnd={ChevronDown} aria-label={`Showing ${name}. Change store`}><span>{name}</span></Button>}>
      <Menu aria-label="Show data for">
        <MenuLabel>Show data for</MenuLabel>
        <MenuItem selected={storeId === 'all'} onClick={() => setStoreId('all')}>{all}</MenuItem>
        <MenuSeparator />
        {myStores.map((s) => <MenuItem key={s.id} selected={storeId === s.id} description={s.status === 'open' ? undefined : storeStatusInfo[s.status].label} onClick={() => setStoreId(s.id)}>{s.name}</MenuItem>)}
      </Menu>
    </Dropdown>
  );
}
