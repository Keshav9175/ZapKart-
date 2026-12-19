/** Makes a small copy of a chosen photo that can be kept with the request, so it is still there after a refresh. */
async function keep(src: string): Promise<string> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return src;
  }
}
export const keepPhotos = (photos: string[]) => Promise.all(photos.map(keep));
