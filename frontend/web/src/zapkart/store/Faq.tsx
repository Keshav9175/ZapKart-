import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../core/utils';
import { Accordion, AccordionGroup } from '../layout/Accordion';
import { SectionHeader } from './Section';

export interface FaqItem {
  id: string;
  question: string;
  answer: ReactNode;
}

export interface FaqProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode;
  text?: ReactNode;
  items: FaqItem[];
}

/** Questions and short answers. The first one starts open, and only one is open at a time. */
export function Faq({ title, text, items, className, ...rest }: FaqProps) {
  const headingId = useId();
  return (
    <section className={cx('mn-faq', className)} aria-labelledby={headingId} {...rest}>
      <SectionHeader title={title} text={text} headingId={headingId} />
      <AccordionGroup exclusive>
        {items.map((item, i) => (
          <Accordion key={item.id} title={item.question} defaultOpen={i === 0}>{item.answer}</Accordion>
        ))}
      </AccordionGroup>
    </section>
  );
}
