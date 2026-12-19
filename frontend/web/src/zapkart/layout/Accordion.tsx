import { createContext, useContext, useId, type DetailsHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';

export type AccordionVariant = 'plain' | 'card';

interface GroupContext {
  name?: string;
  variant?: AccordionVariant;
}
const AccordionGroupContext = createContext<GroupContext>({});

export interface AccordionProps extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, 'title' | 'open' | 'onToggle'> {
  /** The always-visible summary line. */
  title: ReactNode;
  /** Icon before the title. Use only when it names the section. */
  icon?: IconType;
  /** plain (default): hairline under each row, for filter panels and sidebars. card: bordered tile for settings. */
  variant?: AccordionVariant;
  /** Controlled open state. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  bodyClassName?: string;
}

/** A disclosure row built on native <details>/<summary>: keyboard and screen reader support come for free. */
export function Accordion({
  title, icon: Icon, variant, open, defaultOpen = false, onOpenChange, bodyClassName, className, children, ...rest
}: AccordionProps) {
  const group = useContext(AccordionGroupContext);
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const v = variant ?? group.variant ?? 'plain';
  return (
    <details
      name={group.name}
      className={cx('mn-accordion', v === 'card' && 'mn-accordion--card', className)}
      open={isOpen}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        if (next !== isOpen) setOpen(next);
      }}
      {...rest}
    >
      <summary>
        {Icon && <Icon aria-hidden />}
        {title}
      </summary>
      <div className={cx('mn-accordion-body', bodyClassName)}>{children}</div>
    </details>
  );
}

export interface AccordionGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Only one item open at a time (native exclusive <details name>). */
  exclusive?: boolean;
  /** Default variant for every accordion inside. */
  variant?: AccordionVariant;
}

/** Stacks accordions and optionally keeps only one open. */
export function AccordionGroup({ exclusive, variant, className, children, ...rest }: AccordionGroupProps) {
  const id = useId();
  return (
    <AccordionGroupContext.Provider value={{ name: exclusive ? `mn-acc-${id}` : undefined, variant }}>
      <div className={cx('mn-accordion-group', className)} {...rest}>
        {children}
      </div>
    </AccordionGroupContext.Provider>
  );
}
