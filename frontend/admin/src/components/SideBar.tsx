import { useState, type FocusEvent, type PointerEvent } from 'react';
import { Link, NavLink } from 'react-router';
import { PanelLeft } from 'lucide-react';
import { Logo, NavGroup, NavItem, SideNav, SideNavHead, cx } from '@/zapkart';
import { navLabel, visibleNavigation } from '@admin/access/navigation';
import { useNavCounts } from '@admin/state/counts';
import { useSession } from '@admin/state/Session';

/**
 * Main navigation, built from the permissions of the person who is logged in.
 * Open and small are the same element: only the width and the text change, so icons stay where they are.
 */
export function SideBar({ narrow }: { narrow: boolean }) {
  const [folded, setFolded] = useFolded();
  const small = folded && !narrow;
  const { role } = useSession();
  const counts = useNavCounts();
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);

  // The small menu has no text, so the name shows beside the icon
  const point = (e: PointerEvent | FocusEvent) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-name]');
    if (!small || !item || (e.type === 'focus' && !item.matches(':focus-visible'))) return setTip(null);
    const box = item.getBoundingClientRect();
    setTip({ text: item.dataset.name ?? '', top: box.top + box.height / 2, left: box.right + 12 });
  };
  const clear = () => setTip(null);

  const sections = visibleNavigation(role.permissions);
  const group = (s: (typeof sections)[number]) => (
    <NavGroup key={s.id} title={s.title && <span className="adm-nav-text">{s.title}</span>}>
      {s.items.map((e) => {
        const label = navLabel(e, role.scope);
        const count = e.count && counts[e.count] > 0 ? counts[e.count] : undefined;
        return (
          <NavItem
            key={e.to} as={NavLink} to={e.to} end={e.to === '/'} icon={e.icon} count={count} countTone={e.count === 'orders' ? 'primary' : 'neutral'}
            data-name={count ? `${label}, ${count}` : label} badge={count && <i className={cx('adm-nav-dot', e.count === 'orders' && 'is-main')} aria-hidden />}
          >
            <span className="adm-nav-text">{label}</span>
          </NavItem>
        );
      })}
    </NavGroup>
  );

  return (
    <>
      <SideNav aria-label="Main" className={cx('adm-nav', small && 'is-small')} onPointerOver={point} onPointerLeave={clear} onFocus={point} onBlur={clear} onClick={clear}>
        <SideNavHead>
          <Link to="/" className="adm-logo" aria-label="ZapKart admin home"><Logo alt="" /></Link>
        </SideNavHead>
        <nav aria-label="Pages" className="adm-nav-list">
          {sections.filter((s) => s.id !== 'settings').map(group)}
          <div className="adm-nav-end">
            {!narrow && <NavItem icon={PanelLeft} className="adm-menu-toggle" aria-expanded={!small} aria-label={small ? 'Open menu' : 'Close menu'} data-name="Open menu" onClick={() => setFolded(!small)}><span className="adm-nav-text">Close menu</span></NavItem>}
            {sections.filter((s) => s.id === 'settings').map(group)}
          </div>
        </nav>
      </SideNav>
      {small && tip && <span className="adm-nav-tip" style={{ top: tip.top, left: tip.left }} aria-hidden>{tip.text}</span>}
    </>
  );
}

const KEY = 'zapkart-admin-menu';
/** Remembers if the menu is small. */
function useFolded() {
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem(KEY) === 'folded'; } catch { return false; } });
  return [folded, (v: boolean) => { setFolded(v); try { localStorage.setItem(KEY, v ? 'folded' : 'open'); } catch { /* private window */ } }] as const;
}
