const jpeg = Buffer.from([0xff, 0xd8, 0xff]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** True when the bytes look like a JPEG, PNG, or WebP photo, not just a claimed content type. */
export function looksLikeReceiptImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }

  if (buffer.subarray(0, 3).equals(jpeg) || buffer.subarray(0, 8).equals(png)) {
    return true;
  }

  return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
}

/** The MIME type from the file bytes, or '' when it is not a supported photo. */
export function receiptImageMime(buffer) {
  if (!looksLikeReceiptImage(buffer)) {
    return '';
  }

  if (buffer.subarray(0, 3).equals(jpeg)) {
    return 'image/jpeg';
  }

  if (buffer.subarray(0, 8).equals(png)) {
    return 'image/png';
  }

  return 'image/webp';
}
