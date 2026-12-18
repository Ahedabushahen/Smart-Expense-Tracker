export const maxImageBytes = 10 * 1024 * 1024;

const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];

/** Returns a clear message when the file cannot be used, or null when it is a usable photo. */
export function validateImageFile(file: Blob | null | undefined): string | null {
  if (!file) {
    return 'Choose a photo first.';
  }

  if (!allowedImageTypes.includes(file.type)) {
    return 'Only JPG, PNG, or WebP photos can be scanned.';
  }

  if (file.size === 0) {
    return 'That photo file is empty.';
  }

  if (file.size > maxImageBytes) {
    return 'That photo is larger than 10 MB. Choose a smaller one.';
  }

  return null;
}
