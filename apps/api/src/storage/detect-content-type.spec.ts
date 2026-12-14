import { detectContentType } from './detect-content-type';

const bytes = (...values: number[]) => Buffer.from(values);

describe('detectContentType', () => {
  it.each([
    ['application/pdf', Buffer.from('%PDF-1.4\n...')],
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0, 0x00)],
    ['image/png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ['image/webp', Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1')],
  ])('recognises %s from its first bytes', (type, body) => {
    expect(detectContentType(body)).toBe(type);
  });

  it.each([
    ['HTML', Buffer.from('<!doctype html><script>')],
    [
      'a RIFF file that is not WebP (WAV)',
      Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1'),
    ],
    ['a truncated PNG signature', bytes(0x89, 0x50, 0x4e)],
    ['an empty file', Buffer.alloc(0)],
  ])('returns null for %s', (_name, body) => {
    expect(detectContentType(body)).toBeNull();
  });
});
