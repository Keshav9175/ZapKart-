import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { Illustration, type IllustrationName } from '../primitives/Illustration';
import { Logo } from '../primitives/Logo';

/* ---------------------------------------------------------------- Page loader */

export interface PageLoaderProps extends HTMLAttributes<HTMLDivElement> {
  /** page: fills the viewport · overlay: covers its positioned parent · inline: sits in flow. */
  scope?: 'page' | 'overlay' | 'inline';
  label?: ReactNode;
  /** 0–100 shows a determinate bar; omit for indeterminate. */
  progress?: number;
  /** Show the product mark above the bar (page scope). */
  brand?: boolean;
}

/** Loading state for a page, a panel or a region, with an optional branded mark. */
export function PageLoader({ scope = 'inline', label = 'Loading', progress, brand = scope === 'page', className, ...rest }: PageLoaderProps) {
  const det = progress != null;
  return (
    <div className={cx('mn-pageloader', `mn-pageloader--${scope}`, className)} role="status" aria-live="polite" {...rest}>
      {brand && <Logo />}
      <div
        className={cx('mn-pageloader-bar', !det && 'is-indeterminate')}
        role="progressbar"
        aria-valuenow={det ? progress : undefined}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={typeof label === 'string' ? label : 'Loading'}
      >
        <span style={det ? { width: `${progress}%` } : undefined} />
      </div>
      <span className="mn-pageloader-label">{label}</span>
    </div>
  );
}

/* ----------------------------------------------------------------- Error page */

const PRESETS: Record<string, { title: string; text: string; art: IllustrationName }> = {
  '404': { title: 'We couldn’t find that page', text: 'The link may be out of date, or the page was moved. Check the address or go back to your worklist.', art: 'search' },
  '403': { title: 'You don’t have access to this record', text: 'Ask an administrator for access. Requests are logged for compliance.', art: 'error' },
  '500': { title: 'Something went wrong on our side', text: 'Nothing you entered was lost. Try again in a moment; if it keeps happening, contact support.', art: 'error' },
  offline: { title: 'You’re offline', text: 'Changes are saved on this device and will sync when you reconnect.', art: 'error' },
  maintenance: { title: 'Scheduled maintenance', text: 'We’re upgrading the platform and will be back by 2:00 AM CT. Patient data is safe.', art: 'calendar' },
};

export interface ErrorPageProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Preset copy and illustration. */
  kind?: '404' | '403' | '500' | 'offline' | 'maintenance';
  title?: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
  /** Status code shown above the title. Defaults to the kind when it is numeric. */
  code?: ReactNode;
  /** Fill the viewport height. */
  full?: boolean;
}

/** Full-page state for not found, no access, server errors, offline and maintenance. */
export function ErrorPage({ kind = '404', title, text, actions, code, full, className, ...rest }: ErrorPageProps) {
  const p = PRESETS[kind];
  const c = code ?? (/^\d+$/.test(kind) ? kind : null);
  return (
    <div className={cx('mn-errorpage', full && 'is-full', className)} {...rest}>
      <Illustration name={p.art} />
      {c && <span className="mn-errorpage-code">Error {c}</span>}
      <h1>{title ?? p.title}</h1>
      <p>{text ?? p.text}</p>
      {actions && <div className="mn-errorpage-actions">{actions}</div>}
    </div>
  );
}
