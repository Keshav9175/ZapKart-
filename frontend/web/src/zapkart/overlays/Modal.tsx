import { useId, useRef, type ReactNode } from 'react';
import { Portal } from '../core/Portal';
import { cx, useEscape, useFocusTrap, useScrollLock } from '../core/utils';
import { CloseButton } from '../primitives/Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Leading element in the header, e.g. <IconBox tone="danger" size="lg" icon={Trash2} /> for confirms. */
  icon?: ReactNode;
  /** sm 400 (confirm) · md 520 (default) · lg 760. */
  size?: 'sm' | 'md' | 'lg';
  footer?: ReactNode;
  /** Use "alertdialog" for destructive confirms; hides the ✕ and the footer border. */
  role?: 'dialog' | 'alertdialog';
  /** Clicking the backdrop closes it (default true). */
  dismissible?: boolean;
  className?: string;
  children?: ReactNode;
}

/** For focused decisions. Escape and the backdrop close it; focus returns to the trigger. */
export function Modal({ open, onClose, title, description, icon, size = 'md', footer, role = 'dialog', dismissible = true, className, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useEscape(onClose, open);
  useScrollLock(open);
  useFocusTrap(ref, open);
  const confirm = role === 'alertdialog';

  return (
    <Portal>
      <div
        className={cx('mn-overlay', open && 'is-open')}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        aria-hidden={!open}
        inert={!open}
        onMouseDown={(e) => {
          if (dismissible && e.target === e.currentTarget) onClose();
        }}
      >
        <div ref={ref} className={cx('mn-modal', size !== 'md' && `mn-modal--${size}`, className)} tabIndex={-1}>
          <div className="mn-modal-header">
            {icon}
            <div>
              <h2 className="mn-modal-title" id={titleId}>{title}</h2>
              {description && <p className="mn-modal-desc" id={descId}>{description}</p>}
            </div>
            {!confirm && <CloseButton onClick={onClose} />}
          </div>
          {children && <div className="mn-modal-body">{children}</div>}
          {footer && (
            <div className="mn-modal-footer" style={confirm && !children ? { borderTop: 0 } : undefined}>
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
