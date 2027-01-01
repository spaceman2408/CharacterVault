/**
 * @fileoverview Thumbnail generation utility for character images.
 * @module @utils/thumbnail
 */

const THUMBNAIL_MAX_WIDTH = 128;
const THUMBNAIL_MAX_HEIGHT = 192;
const THUMBNAIL_QUALITY = 0.7; // JPEG quality

/**
 * Generate a thumbnail from an image data URL.
 * Creates a small JPEG (128x192 max) for efficient display in the vault view.
 * @param imageDataUrl - The full-resolution image data URL (base64)
 * @returns Promise resolving to the thumbnail data URL (JPEG base64)
 */
export async function generateThumbnail(imageDataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(
        THUMBNAIL_MAX_WIDTH / img.naturalWidth,
        THUMBNAIL_MAX_HEIGHT / img.naturalHeight,
        1 // never upscale
      );
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', THUMBNAIL_QUALITY));
    };
    img.onerror = reject;
    img.src = imageDataUrl;
  });
}

/** Sharp, display-sized copy of a picture. Throws where canvas decoding is unavailable. */
export async function generatePortraitThumbnail(imageDataUrl: string, maxWidth = 480, maxHeight = 960): Promise<string> {
  const bitmap = await createImageBitmap(await (await fetch(imageDataUrl)).blob());
  try {
    const scale = Math.min(maxWidth / bitmap.width, maxHeight / bitmap.height, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.85);
    // Safari can't write WebP and returns a PNG several times the size.
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bitmap.close();
  }
}
