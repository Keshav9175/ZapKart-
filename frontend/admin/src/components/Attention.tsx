import { useNavigate } from 'react-router';
import { Card, IconBox, List, ListItem } from '@/zapkart';
import { ago } from '@admin/data/clock';
import { useNow } from '@admin/state/AdminData';
import { useAlerts } from './Alerts';
import { State } from './States';

/** Problems to fix now, worst first. Each row opens the place where it can be fixed. */
export function Attention({ limit = 6 }: { limit?: number }) {
  const alerts = useAlerts().slice(0, limit);
  const now = useNow();
  const go = useNavigate();
  return (
    <Card as="section" title="Needs attention" titleAs="h2" flush>
      {alerts.length === 0 ? <State art="all-done" title="Nothing needs you right now" text="Late orders and empty shelves show up here." /> : (
        <List className="adm-links" onChange={(id) => { const a = alerts.find((x) => x.id === id); if (a) go(a.to); }} value="">
          {alerts.map((a) => <ListItem key={a.id} value={a.id} leading={<IconBox icon={a.icon} tone={a.tone} />} title={a.text} sub={a.meta} meta={a.at !== undefined && <span className="mn-caption">{ago(a.at, now)}</span>} />)}
        </List>
      )}
    </Card>
  );
}
