import type { HTMLAttributes, KeyboardEvent, ReactNode, SyntheticEvent } from 'react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';

export interface TreeNode {
  id: string;
  label: ReactNode;
  /** Icon that names the item type (Folder, FileText). */
  icon?: IconType;
  /** Child nodes. A node with children is a branch and can expand. */
  children?: TreeNode[];
}

export interface TreeProps extends Omit<HTMLAttributes<HTMLUListElement>, 'onChange' | 'defaultValue'> {
  items: TreeNode[];
  /** Active leaf id. */
  value?: string;
  defaultValue?: string;
  onChange?: (id: string, node: TreeNode) => void;
  /** Expanded branch ids. */
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
}

/** Expandable folder tree for documents and hierarchies. Branches use native <details>. */
export function Tree({
  items, value, defaultValue, onChange, expanded, defaultExpanded = [], onExpandedChange, className, ...rest
}: TreeProps) {
  const [active, setActive] = useControllable<string | undefined>(value, defaultValue, undefined);
  const [open, setOpen] = useControllable<string[]>(expanded, defaultExpanded, onExpandedChange);

  const pick = (node: TreeNode) => {
    setActive(node.id);
    onChange?.(node.id, node);
  };
  const onToggle = (id: string) => (e: SyntheticEvent<HTMLDetailsElement>) => {
    const isOpen = e.currentTarget.open;
    if (isOpen === open.includes(id)) return;
    setOpen(isOpen ? [...open, id] : open.filter((x) => x !== id));
  };

  const render = (nodes: TreeNode[]): ReactNode =>
    nodes.map((node) => {
      const Icon = node.icon;
      if (node.children) {
        return (
          <li key={node.id}>
            <details open={open.includes(node.id)} onToggle={onToggle(node.id)}>
              <summary>
                {Icon && <Icon aria-hidden />}
                {node.label}
              </summary>
              <ul>{render(node.children)}</ul>
            </details>
          </li>
        );
      }
      const isActive = active === node.id;
      return (
        <li
          key={node.id}
          className={cx('mn-tree-leaf', isActive && 'is-active')}
          tabIndex={0}
          aria-current={isActive ? 'true' : undefined}
          onClick={() => pick(node)}
          onKeyDown={(e: KeyboardEvent<HTMLLIElement>) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              pick(node);
            }
          }}
        >
          {Icon && <Icon aria-hidden />}
          {node.label}
        </li>
      );
    });

  return (
    <ul className={cx('mn-tree', className)} {...rest}>
      {render(items)}
    </ul>
  );
}
