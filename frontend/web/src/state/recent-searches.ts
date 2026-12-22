/** The last words searched, kept in this browser only. */
const KEY = 'zapkart-searches';
const MOST = 5;

export function recentSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string').slice(0, MOST) : [];
  } catch {
    return [];
  }
}

export function rememberSearch(query: string) {
  const text = query.trim().slice(0, 60);
  if (!text) return;
  const others = recentSearches().filter((s) => s.toLowerCase() !== text.toLowerCase());
  try {
    localStorage.setItem(KEY, JSON.stringify([text, ...others].slice(0, MOST)));
  } catch { /* a private window may not allow it */ }
}
