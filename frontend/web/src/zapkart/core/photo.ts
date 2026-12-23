/**
 * Side of a saved profile photo, in pixels. The biggest place it shows is 72 px, and the sharpest phones draw 3 dots per pixel (216),
 * so 256 looks sharp everywhere and takes only about 10 to 20 KB in the database.
 */
const SIDE = 256;

/**
 * Cuts a chosen picture to a square and makes it small, before it is uploaded.
 * Tall pictures are cut a little above the middle, because that is where the face is.
 */
export async function squarePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cut = Math.min(img.naturalWidth, img.naturalHeight);
    const side = Math.min(SIDE, cut);
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    // See-through pictures get a white background, because JPG has none
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, side, side);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - cut) / 2, (img.naturalHeight - cut) * 0.35, cut, cut, 0, 0, side, side);
    const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    if (!photo) throw new Error('No picture');
    return photo;
  } catch {
    throw new Error('This photo can’t be opened. Use a JPG, PNG or WebP photo.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
