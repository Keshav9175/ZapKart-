import { useEffect, useState } from 'react';

const seen = new Set<string>();

/** True for a moment the first time a list opens, so its loading state can be seen. */
export function useFirstLoad(key: string): boolean {
  const [loading, setLoading] = useState(!seen.has(key));
  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => { seen.add(key); setLoading(false); }, 450);
    return () => window.clearTimeout(timer);
  }, [key, loading]);
  return loading;
}
