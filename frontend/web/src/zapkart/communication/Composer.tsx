import { useLayoutEffect, useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { Send } from 'lucide-react';
import { hotkeyText } from '../core/hotkey';
import { cx, useControllable } from '../core/utils';
import { Button } from '../primitives/Button';

export interface ComposerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** Controlled text. */
  value?: string;
  /** Initial text when uncontrolled. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Called with the trimmed text on the send button or Ctrl/⌘ + Enter. */
  onSend?: (value: string) => void;
  placeholder?: string;
  /** Accessible name for the textarea. */
  label?: string;
  /** Left side of the bar: attach, dictate, AI draft… */
  tools?: ReactNode;
  sendLabel?: string;
  /** Show the ⌘ ↵ / Ctrl ↵ hint on the send button. */
  showShortcut?: boolean;
  /** Empty the field after a send (uncontrolled only). Default true. */
  clearOnSend?: boolean;
  /** The textarea grows with its content up to this many lines, then scrolls. Default 8. */
  maxRows?: number;
  disabled?: boolean;
  /** There is something to send besides text, such as a photo. */
  ready?: boolean;
  /** Between the text and the bar: photos about to be sent. */
  attachments?: ReactNode;
  name?: string;
  textareaRef?: Ref<HTMLTextAreaElement>;
}

/** Message box with a tool bar and send button. Grows with its text; Ctrl/⌘ + Enter sends. */
export function Composer({
  value, defaultValue = '', onChange, onSend, placeholder = 'Write a message…', label = 'Message', tools,
  sendLabel = 'Send', showShortcut, clearOnSend = true, maxRows = 8, disabled, ready, attachments, name, textareaRef, className, ...rest
}: ComposerProps) {
  const [text, setText] = useControllable(value, defaultValue, onChange);
  const inner = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const line = parseFloat(cs.lineHeight) || 20;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const max = line * maxRows + pad;
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, max);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }, [text, maxRows]);

  const canSend = !disabled && (text.trim().length > 0 || !!ready);
  const send = () => {
    if (!canSend) return;
    onSend?.(text.trim());
    if (clearOnSend) setText('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      send();
    }
  };
  const setRef = (el: HTMLTextAreaElement | null) => {
    inner.current = el;
    if (typeof textareaRef === 'function') textareaRef(el);
    else if (textareaRef) textareaRef.current = el;
  };

  return (
    <div className={cx('mn-composer', className)} {...rest}>
      <textarea
        ref={setRef}
        rows={1}
        name={name}
        value={text}
        placeholder={placeholder}
        aria-label={label}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {attachments}
      <div className="mn-composer-bar">
        {tools}
        <span className="mn-spacer" />
        <Button variant="primary" size="sm" icon={Send} onClick={send} disabled={!canSend} shortcut={showShortcut ? hotkeyText('↵') : undefined}>
          {sendLabel}
        </Button>
      </div>
    </div>
  );
}
