import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { RefreshCw } from 'lucide-react';
import { Art, Button, ButtonLink, cx, EmptyState, Skeleton, type ArtName } from '@/zapkart';
import { useSession } from '@admin/state/Session';

export interface StateProps {
  art: ArtName;
  title: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
  /** Fill the page instead of sitting inside a card or table. */
  page?: boolean;
}

/** Empty, finished and failed moments. One drawing, one sentence, one way forward. */
export function State({ art, title, text, actions, page }: StateProps) {
  return <EmptyState className={cx('adm-state', page && 'adm-state--page')} art={<Art name={art} />} title={title} text={text} actions={actions} />;
}

export function NoAccess() {
  const { role } = useSession();
  return (
    <State
      page art="no-access" title="You don’t have access to this page"
      text={`Your role is ${role.name}. Ask your manager or a super admin if you need this page for your work.`}
      actions={<ButtonLink as={Link} to="/" variant="primary">Go to home</ButtonLink>}
    />
  );
}

export function NotFound({ what = 'page', back = '/', backLabel = 'Go to home' }: { what?: string; back?: string; backLabel?: string }) {
  return (
    <State
      page art="no-results" title={`We can’t find this ${what}`}
      text={what === 'page' ? 'The link may be old or typed wrong.' : `It may have been removed, or it belongs to a store you don’t work at.`}
      actions={<ButtonLink as={Link} to={back} variant="primary">{backLabel}</ButtonLink>}
    />
  );
}

export function LoadError({ page, what = 'this page', onRetry }: { page?: boolean; what?: string; onRetry?: () => void }) {
  const { setScreen } = useSession();
  return (
    <State
      page={page} art="load-error" title={`We couldn’t load ${what}`} text="Check your internet and try again. Nothing you saved is lost."
      actions={<Button variant="primary" icon={RefreshCw} onClick={onRetry ?? (() => setScreen('ready'))}>Try again</Button>}
    />
  );
}

/* --------------------------------------------------------------- Skeletons */

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mn-stat-row adm-skeleton-stats">{[0, 1, 2, 3].map((i) => <div key={i} className="mn-stat"><Skeleton width="48%" /><Skeleton width="36%" height={28} /><Skeleton width="62%" /></div>)}</div>
      <div className="adm-two">
        <div className="mn-card adm-skeleton-card"><Skeleton width="30%" height={16} />{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} width={`${92 - i * 7}%`} height={20} />)}</div>
        <div className="mn-card adm-skeleton-card"><Skeleton width="44%" height={16} />{[0, 1, 2, 3].map((i) => <Skeleton key={i} width={`${88 - i * 9}%`} height={20} />)}</div>
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="adm-two" aria-busy="true" aria-label="Loading">
      <div className="mn-card adm-skeleton-card"><Skeleton width="28%" height={16} />{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="u-row"><Skeleton width={40} height={40} /><Skeleton width={`${64 - i * 5}%`} height={14} /></div>)}</div>
      <div className="mn-card adm-skeleton-card"><Skeleton width="40%" height={16} /><Skeleton width="80%" /><Skeleton width="66%" /><Skeleton width="72%" /></div>
    </div>
  );
}
