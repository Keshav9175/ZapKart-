import { useEffect, useState, type ReactNode } from 'react';
import { PenLine } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '@/zapkart';

/** Asks before a link takes the shopper away from typed work. Render `confirm` on the page. */
export function useLeaveGuard(dirty: boolean): ReactNode {
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [to, setTo] = useState('/');
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.origin !== window.location.origin || link.pathname === window.location.pathname || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      setTo(link.pathname + link.search);
      setAsking(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);
  return <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={() => navigate(to)} icon={PenLine} title="Leave without sending?" text="What you typed will be lost." confirm="Leave" cancel="Keep writing" />;
}
