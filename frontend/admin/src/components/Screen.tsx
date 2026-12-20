import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { Page, PageHeader, type PageProps } from '@/zapkart';
import type { Permission } from '@admin/access/permissions';
import { useSession } from '@admin/state/Session';
import { NoAccess } from './States';

export interface ScreenProps {
  title: string;
  /** Next to the title: a status. */
  badge?: ReactNode;
  actions?: ReactNode;
  /** Link above the title on pages that sit under another page. */
  back?: { to: string; label: string };
  /** Page shows "no access" without this permission. */
  needs?: Permission;
  width?: PageProps['width'];
  children: ReactNode;
}

/** Frame for every page: permission check, title, actions, then the content. */
export function Screen({ title, badge, actions, back, needs, width = 'wide', children }: ScreenProps) {
  const { can } = useSession();
  const allowed = !needs || can(needs);

  useEffect(() => {
    document.title = `${allowed ? title : 'No access'} | ZapKart Admin`;
  }, [title, allowed]);

  if (!allowed) return <Page width={width}><h1 className="u-sr">No access</h1><NoAccess /></Page>;
  return (
    <Page width={width} className="adm-page">
      {back && <Link className="adm-back" to={back.to}><ChevronLeft aria-hidden />{back.label}</Link>}
      <PageHeader title={<span className="adm-title">{title}{badge}</span>} actions={actions} />
      {children}
    </Page>
  );
}
