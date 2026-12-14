import type { UploadContentType } from '@repo/contracts';

/**
 * The file's real type, read from its first bytes ("magic numbers"). The type
 * the browser sends is the uploader's claim and can be anything, so uploads
 * are checked and stored with this one instead. Returns null for anything
 * that isn't one of the types we accept.
 */
export function detectContentType(body: Buffer): UploadContentType | null {
  const starts = (bytes: number[], offset = 0) =>
    body.length >= offset + bytes.length &&
    bytes.every((byte, i) => body[offset + i] === byte);
  const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

  if (starts(ascii('%PDF-'))) return 'application/pdf';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  if (starts(ascii('RIFF')) && starts(ascii('WEBP'), 8)) return 'image/webp';
  return null;
}
