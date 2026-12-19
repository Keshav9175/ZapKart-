import { useCallback, useEffect, useState } from 'react';
import './ApiStatus.css';

// The shape of the reply from GET /api/v1/health.
type Health = { status: 'ok' | 'error'; mysql?: 'up' | 'down'; mongo?: 'up' | 'down' };

type Status =
  | { kind: 'checking' }
  | { kind: 'ok' }
  | { kind: 'problem'; health: Health } // API answered, but something is down (503)
  | { kind: 'offline' }; // API did not answer at all

const HEALTH_URL = `${import.meta.env.VITE_API_URL}/api/v1/health`;

export default function ApiStatus() {
  const [status, setStatus] = useState<Status>({ kind: 'checking' });

  const check = useCallback(async (signal?: AbortSignal) => {
    setStatus({ kind: 'checking' });
    try {
      const response = await fetch(HEALTH_URL, { signal });
      const health = (await response.json()) as Health;
      setStatus(response.ok ? { kind: 'ok' } : { kind: 'problem', health });
    } catch {
      if (!signal?.aborted) setStatus({ kind: 'offline' });
    }
  }, []);

  // Check once when the page opens. Cancel it if the component goes away.
  useEffect(() => {
    const controller = new AbortController();
    void check(controller.signal);
    return () => controller.abort();
  }, [check]);

  return (
    <section className={`api-status api-status--${status.kind}`} aria-live="polite">
      <span className="api-status__dot" aria-hidden="true" />
      <div className="api-status__text">
        <strong>{TITLES[status.kind]}</strong>
        {status.kind === 'problem' && (
          <span>
            MySQL: {status.health.mysql ?? 'unknown'} · MongoDB: {status.health.mongo ?? 'unknown'}
          </span>
        )}
        {status.kind === 'offline' && <span>Is the backend running? (npm run dev in backend)</span>}
      </div>
      <button type="button" onClick={() => void check()} disabled={status.kind === 'checking'}>
        Check again
      </button>
    </section>
  );
}

const TITLES: Record<Status['kind'], string> = {
  checking: 'Checking API…',
  ok: 'API connected',
  problem: 'API is running, but a database is down',
  offline: "Can't reach the API",
};
