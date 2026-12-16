import { API_URL, tokenStore } from './api.js';

export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/gif,image/webp';
const MAX_DIMENSION = 2048;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Downscales large photos in the browser before upload (faster uploads, less
 * storage). GIFs are kept as-is so animations survive.
 */
export async function prepareImage(file) {
  if (!ACCEPTED_IMAGES.split(',').includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, GIF or WebP image.');
  }
  if (file.type === 'image/gif') {
    if (file.size > MAX_BYTES) throw new Error('GIFs must be smaller than 5 MB.');
    return file;
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error("That image couldn't be read. Try a different file.");
  }
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= 1024 * 1024) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) return file;
  if (blob.size > MAX_BYTES) throw new Error('That image is too large (max 5 MB).');
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
}

/** Uploads an image to GridFS via the REST endpoint; resolves to { id, url }. */
export async function uploadImage(file) {
  const prepared = await prepareImage(file);
  const form = new FormData();
  form.append('image', prepared, prepared.name);
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(`${API_URL}/api/uploads`, {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Upload failed. Please try again.');
  return body;
}
