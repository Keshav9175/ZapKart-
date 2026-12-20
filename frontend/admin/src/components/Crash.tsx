import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/zapkart';
import { State } from './States';

/** Last resort: the whole app stopped. It can't rely on any app data, so it only offers a reload. */
export function AppCrash() {
  return (
    <main className="adm-crash">
      <title>Something went wrong | ZapKart Admin</title>
      <State
        page art="load-error" title="Something went wrong" text="It’s not your fault. Reload to continue. You stay logged in."
        actions={<Button variant="primary" icon={RefreshCw} onClick={() => window.location.reload()}>Reload</Button>}
      />
    </main>
  );
}

interface PageGuardProps { children: ReactNode; onRetry?: () => void; onHome?: () => void }

/** When one page breaks, only that page shows the problem. The menu and top bar keep working. */
export class PageGuard extends Component<PageGuardProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  retry = () => { this.props.onRetry?.(); this.setState({ failed: false }); };
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <State
        page art="load-error" title="This page stopped working" text="Try again, or open another page. The rest of ZapKart still works."
        actions={<>{this.props.onHome && <Button onClick={this.props.onHome}>Go to home</Button>}<Button variant="primary" icon={RefreshCw} onClick={this.retry}>Try again</Button></>}
      />
    );
  }
}
