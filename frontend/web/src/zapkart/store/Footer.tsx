import type { ElementType, HTMLAttributes } from 'react';
import { Logo } from '../primitives/Logo';
import { Text } from '../primitives/Text';

export interface FooterColumn {
  title: string;
  links: Array<{ label: string; to: string }>;
}

export interface StoreFooterProps extends HTMLAttributes<HTMLElement> {
  linkAs: ElementType;
  tagline: string;
  columns: FooterColumn[];
  note: string;
}

/** Page footer: logo, link columns and a closing note. */
export function StoreFooter({ linkAs: LinkTag, tagline, columns, note, ...rest }: StoreFooterProps) {
  return (
    <footer className="mn-store-footer" {...rest}>
      <div className="mn-container">
        <div className="mn-store-footer-top">
          <div className="mn-store-footer-brand">
            <Logo size="lg" />
            <Text variant="meta" as="p">{tagline}</Text>
          </div>
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <Text as="h2" variant="item-title">{col.title}</Text>
              <ul>
                {col.links.map((l) => <li key={l.label}><LinkTag to={l.to}>{l.label}</LinkTag></li>)}
              </ul>
            </nav>
          ))}
        </div>
        <Text as="p" variant="caption" className="mn-store-footer-note">{note}</Text>
      </div>
    </footer>
  );
}
