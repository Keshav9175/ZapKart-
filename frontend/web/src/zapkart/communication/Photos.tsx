import { useState } from 'react';
import { cx } from '../core/utils';
import { Modal } from '../overlays/Modal';

export interface PhotosProps {
  photos: string[];
  className?: string;
}

/** Small photos in a row. Press one to see it larger. */
export function Photos({ photos, className }: PhotosProps) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <span className={cx('mn-photos', className)}>
        {photos.map((src, i) => <button key={src + i} type="button" aria-label={`Open photo ${i + 1} of ${photos.length}`} onClick={() => setOpen(i)}><img src={src} alt="" /></button>)}
      </span>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={photos.length > 1 ? `Photo ${(open ?? 0) + 1} of ${photos.length}` : 'Photo'}>
        {open !== null && <img className="mn-photo-large" src={photos[open]} alt={`Photo ${open + 1}`} />}
      </Modal>
    </>
  );
}
