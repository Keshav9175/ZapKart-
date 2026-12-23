import { useId, useRef, useState, type CSSProperties, type DragEvent, type HTMLAttributes, type ReactNode } from 'react';
import { Camera, FileCheck, FileText, FileWarning, Trash2, Upload, X } from 'lucide-react';
import { squarePhoto } from '../core/photo';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Avatar } from '../primitives/Avatar';
import { Button } from '../primitives/Button';
import { IconBox } from '../primitives/IconBox';

/* --------------------------------------------------------------- Dropzone */

export interface DropzoneProps extends Omit<HTMLAttributes<HTMLLabelElement>, 'onDrop' | 'title'> {
  /** Called with the picked or dropped files. */
  onFiles?: (files: File[]) => void;
  /** e.g. ".pdf,.jpg,.png" or "image/*". */
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  title?: ReactNode;
  /** Formats, size limit and what belongs here. */
  description?: ReactNode;
  icon?: IconType;
}

/** Drag-and-drop or click-to-browse file picker. Say which formats and sizes are accepted. */
export function Dropzone({
  onFiles, accept, multiple = true, disabled, title = 'Drop files or browse', description, icon = Upload, className, ...rest
}: DropzoneProps) {
  const [over, setOver] = useState(false);
  const id = useId();
  const descId = `${id}-desc`;

  const take = (list: FileList | null) => {
    if (!list || disabled) return;
    const files = [...list];
    if (files.length) onFiles?.(multiple ? files : files.slice(0, 1));
  };
  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    if (!disabled) setOver(on);
  };

  return (
    <label
      className={cx('mn-dropzone', over && 'is-dragover', disabled && 'is-disabled', className)}
      onDragEnter={drag(true)}
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      {...rest}
    >
      <IconBox icon={icon} size="lg" />
      <strong>{title}</strong>
      {description && <span id={descId}>{description}</span>}
      <input
        type="file"
        className="u-sr"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-describedby={description ? descId : undefined}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/* --------------------------------------------------------------- FileItem */

export interface FileItemProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  name: string;
  /** uploading (shows progress) · done · error. */
  status?: 'uploading' | 'done' | 'error';
  /** 0–100 while uploading. */
  progress?: number;
  /** Size or status line, e.g. "1.8 MB of 2.4 MB" or "320 KB · Uploaded just now". */
  meta?: ReactNode;
  /** Override the file icon. */
  icon?: IconType;
  /** Cancel while uploading, delete when done. Shows the trailing button. */
  onRemove?: () => void;
  /** Accessible name for the trailing button. */
  removeLabel?: string;
}

/** One file in an upload list. Uploading rows show progress; finished rows can be deleted. */
export function FileItem({
  name, status = 'done', progress = 0, meta, icon, onRemove, removeLabel, className, ...rest
}: FileItemProps) {
  const Icon = icon ?? (status === 'error' ? FileWarning : status === 'done' ? FileCheck : FileText);
  const tone = status === 'error' ? 'danger' : status === 'done' ? 'success' : 'neutral';
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className={cx('mn-file', className)} {...rest}>
      <IconBox icon={Icon} tone={tone} />
      <div className="mn-file-main">
        {status === 'uploading' ? (
          <>
            <div className="u-row u-between">
              <b className="u-truncate">{name}</b>
              {meta && <span className="u-faint u-xs">{meta}</span>}
            </div>
            <div
              className="mn-progress mn-progress--sm"
              role="progressbar"
              aria-label={`Uploading ${name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <span style={{ '--v': `${pct}%` } as CSSProperties} />
            </div>
          </>
        ) : (
          <>
            <b className="u-truncate">{name}</b>
            {meta && <span className={cx('u-xs', status === 'error' ? 'mn-file-error' : 'u-faint')}>{meta}</span>}
          </>
        )}
      </div>
      {onRemove && (
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={status === 'uploading' ? X : Trash2}
          aria-label={removeLabel ?? (status === 'uploading' ? `Cancel upload of ${name}` : `Delete ${name}`)}
          onClick={onRemove}
        />
      )}
    </div>
  );
}

/* ----------------------------------------------------------- AvatarUpload */

export interface AvatarUploadProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'title'> {
  /** The person's full name (seeds the portrait and initials). */
  name: string;
  /** Current photo URL. */
  src?: string;
  /** Saves the picture, already square and small. Throw an Error to show its message. */
  onUpload: (photo: Blob) => Promise<void>;
  /** Takes the photo off. Throw an Error to show its message. */
  onRemove: () => Promise<void>;
  title?: ReactNode;
  hint?: ReactNode;
}

/** Profile photo with a small camera on it: press it to choose a picture. Falls back to the illustrated portrait. */
export function AvatarUpload({ name, src, onUpload, onRemove, title = 'Profile photo', hint = 'JPG, PNG or WebP', className, ...rest }: AvatarUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove'>();
  const [error, setError] = useState<string>();
  const browse = () => { if (!busy) fileRef.current?.click(); };
  const run = async (what: 'upload' | 'remove', work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(undefined);
    }
  };
  const words = src ? 'Change photo' : 'Add photo';

  return (
    <div className={cx('mn-avatar-upload', className)} {...rest}>
      {/* The button beside it says the same, so this one is for the mouse only */}
      <button type="button" className="mn-avatar-upload-btn" onClick={browse} aria-hidden tabIndex={-1} title={words} aria-busy={busy ? true : undefined}>
        <Avatar name={name} size="2xl" src={src} />
        <span className="mn-avatar-upload-badge"><Camera aria-hidden /></span>
      </button>
      <div className="mn-avatar-upload-text">
        <b>{title}</b>
        {error ? <span className="mn-avatar-upload-error" role="alert">{error}</span> : <span className="u-faint u-xs">{hint}</span>}
        <div className="u-row">
          <Button size="sm" loading={busy === 'upload'} onClick={browse}>{words}</Button>
          {src && <Button variant="ghost" size="sm" loading={busy === 'remove'} onClick={() => void run('remove', onRemove)}>Remove</Button>}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="u-sr"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void run('upload', async () => onUpload(await squarePhoto(file)));
        }}
      />
    </div>
  );
}
