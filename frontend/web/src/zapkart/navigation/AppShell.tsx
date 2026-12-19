import { createContext, useContext, useEffect, useMemo, useRef, type ComponentProps, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { Menu as MenuIcon } from 'lucide-react';
import { cx, useControllable, useEscape } from '../core/utils';
import type { IconType } from '../core/types';
import { Button } from '../primitives/Button';
import { IconBox } from '../primitives/IconBox';

/* ---------------------------------------------------------------- AppShell */

export interface AppShellContextValue {
  /** Mobile navigation (rail + side nav) is showing. */
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  toggleNav: () => void;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

/** The surrounding <AppShell>'s mobile-nav state, or null outside a shell. */
export function useAppShell(): AppShellContextValue | null {
  return useContext(AppShellContext);
}

export interface AppShellProps extends ComponentProps<'div'> {
  /** Controlled mobile-nav state. */
  navOpen?: boolean;
  defaultNavOpen?: boolean;
  onNavOpenChange?: (open: boolean) => void;
}

/**
 * The app frame: `<Rail>`, optional `<SideNav>`, then `<Main>`. Fills the viewport.
 * Below 900px the side nav (and below 640px the rail) slide in when the Topbar menu
 * button is pressed; a click outside them, choosing a nav item or Escape closes them.
 */
export function AppShell({ navOpen, defaultNavOpen = false, onNavOpenChange, className, children, ...rest }: AppShellProps) {
  const [open, setOpen] = useControllable(navOpen, defaultNavOpen, onNavOpenChange);
  const ref = useRef<HTMLDivElement>(null);
  const setRef = useRef(setOpen);
  setRef.current = setOpen;

  useEscape(() => setOpen(false), open);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && ref.current?.contains(t) && t.closest('.mn-sidenav, .mn-rail, .mn-topbar-menu')) return;
      setRef.current(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const value = useMemo<AppShellContextValue>(
    () => ({ navOpen: open, setNavOpen: (v) => setRef.current(v), toggleNav: () => setRef.current(!open) }),
    [open],
  );

  return (
    <AppShellContext.Provider value={value}>
      <div ref={ref} className={cx('mn-app', open && 'is-nav-open', className)} {...rest}>
        {children}
      </div>
    </AppShellContext.Provider>
  );
}

/* -------------------------------------------------------------------- Main */

/** The column right of the rail and side nav: Topbar, optional Subbar/Toolbar, then Content. */
export function Main({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cx('mn-main', className)} {...rest}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ Topbar */

export interface TopbarProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** P1: names the current view. */
  title: ReactNode;
  /** Icon shown in a tile before the title. */
  icon?: IconType;
  /** Anything before the title text instead of `icon`, e.g. a patient avatar. */
  leading?: ReactNode;
  /** Quieter text after the title (P3), e.g. "Visit note · Dec 14". */
  subtitle?: ReactNode;
  /** Right-aligned controls: icon buttons, the primary action, the user avatar. */
  actions?: ReactNode;
  /** Show the mobile nav button (default: when inside an AppShell). CSS hides it on wide screens. */
  menuButton?: boolean;
  menuLabel?: string;
}

/** Top bar of the main column. Children render after the title (badges, sub-titles). */
export function Topbar({ title, subtitle, icon, leading, actions, menuButton, menuLabel = 'Open navigation', className, children, ...rest }: TopbarProps) {
  const shell = useAppShell();
  const showMenu = menuButton ?? shell !== null;
  return (
    <header className={cx('mn-topbar', className)} {...rest}>
      {showMenu && (
        <Button
          variant="ghost"
          iconOnly
          icon={MenuIcon}
          className="mn-topbar-menu"
          aria-label={menuLabel}
          aria-expanded={shell?.navOpen ?? false}
          onClick={() => shell?.toggleNav()}
        />
      )}
      <div className="mn-topbar-title">
        {icon && <IconBox icon={icon} />}
        {leading}
        {title}
        {subtitle && <span className="mn-t-meta u-truncate">{subtitle}</span>}
        {children}
      </div>
      {actions && <div className="mn-topbar-actions">{actions}</div>}
    </header>
  );
}

/* --------------------------------------------------------- Toolbar, Subbar */

export interface ToolbarProps extends ComponentProps<'div'> {
  /** Hairline under the toolbar (when it sits directly above content). */
  bordered?: boolean;
}

/** A row of filters and actions. Put a <Spacer /> between left and right groups. */
export function Toolbar({ bordered, className, children, ...rest }: ToolbarProps) {
  return (
    <div className={cx('mn-toolbar', bordered && 'mn-toolbar--bordered', className)} {...rest}>
      {children}
    </div>
  );
}

/** Bar under the Topbar holding view tabs and secondary actions. */
export function Subbar({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cx('mn-subbar', className)} {...rest}>
      {children}
    </div>
  );
}

/** Pushes the following items to the end of a toolbar, subbar or navbar. */
export function Spacer({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('mn-spacer', className)} aria-hidden {...rest} />;
}

/* ---------------------------------------------------------- Content, Page */

export interface ContentProps extends ComponentProps<'div'> {
  /** Page-coloured background, for card-based pages (dashboards, charts). */
  page?: boolean;
}

/** The scrolling area of the main column. */
export function Content({ page, className, children, ...rest }: ContentProps) {
  return (
    <div className={cx('mn-content', page && 'mn-content--page', className)} {...rest}>
      {children}
    </div>
  );
}

export interface PageProps extends HTMLAttributes<HTMLElement> {
  /** narrow 760 (forms, settings) · default 1120 · wide 1360 (dashboards, tables). */
  width?: 'narrow' | 'default' | 'wide';
  /** Element to render (default `main`). */
  as?: ElementType;
}

/** Centred, padded page column inside Content. */
export function Page({ width = 'default', as: Tag = 'main', className, children, ...rest }: PageProps) {
  return (
    <Tag className={cx('mn-page', width !== 'default' && `mn-page--${width}`, className)} {...rest}>
      {children}
    </Tag>
  );
}

export interface PageHeaderProps extends Omit<ComponentProps<'div'>, 'title'> {
  /** P1: the page's h1. */
  title: ReactNode;
  /** P2: one sentence on what this page is for or what needs attention. */
  description?: ReactNode;
  /** P4: small line above the title (date, location). */
  eyebrow?: ReactNode;
  /** Right-aligned actions; one primary at most. */
  actions?: ReactNode;
}

export function PageHeader({ title, description, eyebrow, actions, className, children, ...rest }: PageHeaderProps) {
  return (
    <div className={cx('mn-page-header', className)} {...rest}>
      <div>
        {eyebrow && <p className="mn-caption u-m-0">{eyebrow}</p>}
        <h1 className={cx('mn-page-title', eyebrow ? 'u-mt-1' : undefined)}>{title}</h1>
        {description && <p className="mn-page-desc">{description}</p>}
        {children}
      </div>
      {actions && <div className="u-row u-wrap">{actions}</div>}
    </div>
  );
}

export interface SectionTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Small icon buttons on the right (copy, edit). */
  actions?: ReactNode;
  as?: ElementType;
}

/** Heading of a panel section or card group. */
export function SectionTitle({ actions, as: Tag = 'h3', className, children, ...rest }: SectionTitleProps) {
  return (
    <Tag className={cx('mn-section-title', className)} {...rest}>
      {children}
      {actions && <span className="mn-section-actions">{actions}</span>}
    </Tag>
  );
}

/* ------------------------------------------------------- Split and panels */

export interface SplitProps extends ComponentProps<'div'> {
  /** list: fixed-ish list pane (46%) + detail · even: two equal panes. */
  variant?: 'list' | 'even';
}

/** List + detail panes. Each child scrolls on its own; they stack below 900px. */
export function Split({ variant = 'list', className, children, ...rest }: SplitProps) {
  return (
    <div className={cx('mn-split', variant === 'list' && 'mn-split--list', className)} {...rest}>
      {children}
    </div>
  );
}

/** Sticky header of a detail pane (avatar, name, actions). */
export function PanelHead({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cx('mn-panel-head', className)} {...rest}>
      {children}
    </div>
  );
}

export interface PanelSectionProps extends Omit<ComponentProps<'div'>, 'title'> {
  /** Renders a <SectionTitle> first. */
  title?: ReactNode;
  /** Actions for the section title. */
  actions?: ReactNode;
}

/** A divided block inside a detail pane. */
export function PanelSection({ title, actions, className, children, ...rest }: PanelSectionProps) {
  return (
    <div className={cx('mn-panel-section', className)} {...rest}>
      {title && <SectionTitle actions={actions}>{title}</SectionTitle>}
      {children}
    </div>
  );
}
