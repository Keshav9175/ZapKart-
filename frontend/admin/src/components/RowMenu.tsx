import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import { Button, Dropdown, Menu } from '@/zapkart';

const ROOM = 280;

/** "…" menu for a table row. It floats above the table, so a scrolling table never cuts it off. Scrolling closes it. Its clicks never open the row. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({ top: 0, right: 0 });

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);

  const change = (next: boolean) => {
    const b = box.current?.getBoundingClientRect();
    if (next && b) {
      const right = window.innerWidth - b.right;
      setPlace(window.innerHeight - b.bottom < ROOM ? { top: 'auto', bottom: window.innerHeight - b.top + 4, right } : { top: b.bottom + 4, bottom: 'auto', right });
    }
    setOpen(next);
  };
  return (
    <span ref={box} className="u-row" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Dropdown align="end" open={open} onOpenChange={change} trigger={<Button size="sm" variant="ghost" iconOnly icon={Ellipsis} aria-label={label} />}>
        <Menu style={{ position: 'fixed', left: 'auto', ...place }}>{children}</Menu>
      </Dropdown>
    </span>
  );
}
