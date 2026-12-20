import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { WifiOff } from 'lucide-react';
import { AppShell, Banner, Content, Main, PageLoader } from '@/zapkart';
import { PageGuard } from './Crash';
import { SideBar } from './SideBar';
import { TopBar } from './TopBar';

const query = '(max-width: 900px)';
const watch = (fn: () => void) => { const m = window.matchMedia(query); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };

/** The browser says when the internet goes away and comes back. */
const watchOnline = (fn: () => void) => { window.addEventListener('online', fn); window.addEventListener('offline', fn); return () => { window.removeEventListener('online', fn); window.removeEventListener('offline', fn); }; };

/** Side bar, top bar and the page. Same frame for every role. */
export function AppFrame() {
  const narrow = useSyncExternalStore(watch, () => window.matchMedia(query).matches);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  const { pathname } = useLocation();
  // Settings sections are one page, so edits stay while moving between them
  const page = pathname.replace(/^\/settings\/[^/]*$/, '/settings');
  const go = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => { content.current?.scrollTo(0, 0); }, [pathname]);
  return (
    <AppShell>
      <a className="adm-skip" href="#page">Skip to page</a>
      <SideBar narrow={narrow} />
      <Main>
        <TopBar />
        {!online && <Banner tone="warning" icon={WifiOff}>You’re offline. You can look around, but changes won’t save until you’re back.</Banner>}
        <Content page ref={content} id="page" tabIndex={-1}><PageGuard key={page} onHome={pathname === '/' ? undefined : () => go('/')}><Suspense fallback={<PageLoader />}><Outlet /></Suspense></PageGuard></Content>
      </Main>
    </AppShell>
  );
}
