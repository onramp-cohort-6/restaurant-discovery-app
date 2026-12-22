import { BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  FILE_UPLOAD_FIELD,
  UPLOAD_LIMITS,
  type UploadKind,
} from '@repo/contracts';

/**
 * Reads one file from the `file` field, up to the kind's size limit, and
 * nothing else: the whole body is held in memory before any check runs. Past
 * the limit multer stops reading and Nest answers 413.
 */
export const singleUpload = (kind: UploadKind) =>
  FileInterceptor(FILE_UPLOAD_FIELD, {
    limits: { fileSize: UPLOAD_LIMITS[kind].maxBytes, files: 1, fields: 0 },
  });

export function requireFile(file: Express.Multer.File | undefined): Buffer {
  if (!file) throw new BadRequestException('Attach a file.');
  return file.buffer;
}
