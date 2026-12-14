// What each kind of upload accepts. The API enforces these (it checks the
// file's actual bytes, not the type the browser reports); the web app can
// check them first for a faster error.

export const FILE_UPLOAD_FIELD = 'file';

const MB = 1024 * 1024;

export const UPLOAD_LIMITS = {
  // Business registration documents attached to an ownership claim
  claimDocument: {
    contentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    maxBytes: 10 * MB,
  },
  branchPhoto: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * MB,
  },
  restaurantLogo: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 2 * MB,
  },
} as const satisfies Record<
  string,
  { contentTypes: readonly string[]; maxBytes: number }
>;

export type UploadKind = keyof typeof UPLOAD_LIMITS;
export type UploadContentType =
  (typeof UPLOAD_LIMITS)[UploadKind]['contentTypes'][number];
